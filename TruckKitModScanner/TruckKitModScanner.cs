using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

internal sealed class TruckKitModScanner : Form
{
    private readonly TextBox log = new TextBox { ReadOnly = true, Dock = DockStyle.Fill };
    private readonly TextBox folder = new TextBox { ReadOnly = true, Dock = DockStyle.Fill };
    private readonly TextBox status = new TextBox { Multiline = true, ReadOnly = true,
        ScrollBars = ScrollBars.Vertical, Dock = DockStyle.Fill };
    private readonly Button scan = new Button { Text = "Сканировать и сохранить JSON", AutoSize = true };

    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new TruckKitModScanner());
    }

    private TruckKitModScanner()
    {
        Text = "Сканер модов TruckKit";
        ClientSize = new Size(680, 380);
        MinimumSize = new Size(500, 300);
        var layout = new TableLayoutPanel { Dock = DockStyle.Fill, Padding = new Padding(12),
            ColumnCount = 2, RowCount = 6 };
        layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
        layout.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        for (int i = 0; i < 5; i++) layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        layout.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
        AddPicker(layout, 0, "Журнал игры после загрузки нужного профиля", log, delegate
        {
            using (var dialog = new OpenFileDialog { Filter = "Журналы (*.txt;*.log)|*.txt;*.log|Все файлы|*.*" })
                if (dialog.ShowDialog(this) == DialogResult.OK) log.Text = dialog.FileName;
        });
        AddPicker(layout, 2, "Папка mod", folder, delegate
        {
            using (var dialog = new FolderBrowserDialog { ShowNewFolderButton = false })
                if (dialog.ShowDialog(this) == DialogResult.OK) folder.Text = dialog.SelectedPath;
        });
        layout.Controls.Add(scan, 0, 4);
        layout.Controls.Add(status, 0, 5);
        layout.SetColumnSpan(status, 2);
        Controls.Add(layout);
        scan.Click += RunScan;
    }

    private static void AddPicker(TableLayoutPanel layout, int row, string label, TextBox path, EventHandler pick)
    {
        layout.Controls.Add(new Label { Text = label, AutoSize = true }, 0, row);
        layout.Controls.Add(path, 0, row + 1);
        var button = new Button { Text = "Выбрать…", AutoSize = true };
        button.Click += pick;
        layout.Controls.Add(button, 1, row + 1);
    }

    private async void RunScan(object sender, EventArgs args)
    {
        string logPath = log.Text;
        string modPath = folder.Text;
        if (!File.Exists(logPath) || !Directory.Exists(modPath))
        {
            status.Text = "Выбери журнал игры и папку mod.";
            return;
        }
        using (var dialog = new SaveFileDialog { Filter = "JSON (*.json)|*.json", FileName = "mods-scan.json" })
        {
            if (dialog.ShowDialog(this) != DialogResult.OK) return;
            string output = dialog.FileName;
            scan.Enabled = false;
            status.Text = "Читаю журнал…";
            try
            {
                var progress = new Progress<string>(message => status.Text = message);
                status.Text = await Task.Run(() => Scan(logPath, modPath, output, progress));
            }
            catch (Exception error) { status.Text = error.Message; }
            finally { scan.Enabled = true; }
        }
    }

    private static string Scan(string logPath, string folder, string output, IProgress<string> progress)
    {
        var header = new Regex(@"\[mods\] Active (\d+) mods? \(local: \d+, workshop: \d+\)\s*$");
        var pattern = new Regex(@"\[mods\] Active (?:local|workshop) mod (.+?) \(name: (.*), version: (.*?), author: .*\)\s*$");
        var order = new List<Dictionary<string, object>>();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        int expected = -1;
        int remaining = 0;
        foreach (string line in File.ReadLines(logPath))
        {
            var start = header.Match(line);
            if (start.Success)
            {
                expected = int.Parse(start.Groups[1].Value);
                remaining = expected;
                order.Clear();
                seen.Clear();
                continue;
            }
            if (remaining <= 0) continue;
            var match = pattern.Match(line);
            if (!match.Success) continue;
            remaining--;
            string key = match.Groups[1].Value.Trim();
            if (key.Length == 0 || key.Contains("|") || !seen.Add(key)) continue;
            string name = match.Groups[2].Value.Trim();
            string version = match.Groups[3].Value.Trim();
            var mod = new Dictionary<string, object>
                { { "key", key }, { "name", name.Length == 0 ? key : name }, { "sha256", null } };
            if (version.Length > 0 && !Regex.IsMatch(version, @"^(unknown|none|n/a|<[^>]+>|-)$", RegexOptions.IgnoreCase))
                mod["logVersion"] = version;
            order.Add(mod);
        }
        if (expected <= 0) throw new InvalidDataException("В последнем блоке [mods] Active нет активных модов.");
        if (order.Count != expected)
            throw new InvalidDataException(string.Format("Последний блок [mods] Active неполный: {0} из {1}.", order.Count, expected));

        var archives = new Dictionary<string, List<string>>(StringComparer.OrdinalIgnoreCase);
        foreach (string path in Directory.EnumerateFiles(folder))
        {
            string extension = Path.GetExtension(path);
            if (!extension.Equals(".scs", StringComparison.OrdinalIgnoreCase) &&
                !extension.Equals(".zip", StringComparison.OrdinalIgnoreCase)) continue;
            string key = Path.GetFileNameWithoutExtension(path);
            List<string> matches;
            if (!archives.TryGetValue(key, out matches)) archives[key] = matches = new List<string>();
            matches.Add(path);
        }

        int hashed = 0, index = 0;
        var warnings = new StringBuilder();
        foreach (var mod in order)
        {
            string key = (string)mod["key"];
            progress.Report(string.Format("Обработка {0} из {1}: {2}", ++index, order.Count, key));
            List<string> matches;
            if (!archives.TryGetValue(key, out matches) || matches.Count != 1)
            {
                warnings.AppendLine(key + (matches == null ? ": архив не найден" : ": найдено несколько архивов"));
                continue;
            }
            try
            {
                using (var stream = File.OpenRead(matches[0]))
                using (var hash = SHA256.Create())
                    mod["sha256"] = BitConverter.ToString(hash.ComputeHash(stream)).Replace("-", "").ToLowerInvariant();
                mod["filename"] = Path.GetFileName(matches[0]);
                hashed++;
            }
            catch (IOException error) { warnings.AppendLine(key + ": " + error.Message); }
            catch (UnauthorizedAccessException error) { warnings.AppendLine(key + ": " + error.Message); }
        }
        var serializer = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        string json = serializer.Serialize(new { schema = 1, order = order });
        File.WriteAllText(output, json, new UTF8Encoding(false));
        return string.Format("Сохранено: {0}\r\nХешей рассчитано: {1} из {2}.\r\n{3}", output, hashed, order.Count, warnings);
    }
}
