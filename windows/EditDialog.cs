namespace OzelDersTakip;

sealed class EditDialog : Form
{
    private readonly GlassPanel fields = new()
    {
        IsBackdrop = true, Dock = DockStyle.Fill, AutoSize = true, Padding = new Padding(20), ColumnCount = 1
    };

    public EditDialog(string title)
    {
        Text = title;
        StartPosition = FormStartPosition.CenterParent;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        ClientSize = new Size(370, 220);
        AutoSize = true;
        AutoSizeMode = AutoSizeMode.GrowAndShrink;
        MinimumSize = new Size(390, 0);
        MaximizeBox = MinimizeBox = ShowInTaskbar = false;
        BackColor = Color.White;
        Font = new Font("Segoe UI", 10);
        Controls.Add(fields);
    }

    public TextBox TextField(string label, string value, int maxLength = 120)
    {
        var field = new TextBox { Text = value, MaxLength = maxLength };
        AddField(label, field);
        return field;
    }

    public DateTimePicker DateField(string label, DateTime value)
    {
        var field = new DateTimePicker { Format = DateTimePickerFormat.Short, Value = value };
        AddField(label, field);
        return field;
    }

    public NumericUpDown AmountField(string label, decimal value, decimal minimum = 0)
    {
        var field = new NumericUpDown
        {
            DecimalPlaces = 2, ThousandsSeparator = true,
            Maximum = 999999999.99m, Minimum = minimum, Value = value
        };
        AddField(label, field);
        return field;
    }

    private void AddField(string label, Control field)
    {
        fields.Controls.Add(new Label { BackColor = Color.Transparent, Text = label, AutoSize = true, Margin = new Padding(0, 6, 0, 4) });
        field.Dock = DockStyle.Top;
        field.Margin = new Padding(0, 0, 0, 8);
        fields.Controls.Add(field);
    }

    public bool Confirm(Form owner, Func<string?> validate)
    {
        var actions = new FlowLayoutPanel
        {
            BackColor = Color.Transparent, AutoSize = true, Dock = DockStyle.Fill, FlowDirection = FlowDirection.RightToLeft,
            Margin = new Padding(0, 10, 0, 0)
        };
        var cancel = MainForm.ActionButton("Vazgeç");
        cancel.DialogResult = DialogResult.Cancel;
        var save = MainForm.ActionButton("Kaydet", primary: true);
        save.Click += (_, _) =>
        {
            string? validationError = validate();
            if (validationError is null)
                DialogResult = DialogResult.OK;
            else
                MessageBox.Show(this, validationError, Text, MessageBoxButtons.OK, MessageBoxIcon.Warning);
        };
        actions.Controls.AddRange([save, cancel]);
        fields.Controls.Add(actions);
        AcceptButton = save;
        CancelButton = cancel;
        return ShowDialog(owner) == DialogResult.OK;
    }
}
