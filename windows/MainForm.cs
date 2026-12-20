namespace OzelDersTakip;

sealed class MainForm : Form
{
    private static readonly Color Ink = Color.FromArgb(29, 40, 55);
    private static readonly Color Muted = Color.FromArgb(81, 96, 113);
    private static readonly Color Background = Color.FromArgb(240, 245, 247);
    private static readonly Color Accent = Color.FromArgb(0, 100, 94);
    private readonly LocalStore store;
    private readonly TextBox search = new() { Dock = DockStyle.Fill, PlaceholderText = "Öğrenci ara" };
    private readonly DataGridView students = Grid("Öğrenci adı");
    private readonly DataGridView lessons = Grid("Tarih", "Konu", "Ücret");
    private readonly DataGridView payments = Grid("Tarih", "Tutar", "Not");
    private readonly Label selectedName = Caption("Öğrenci seç", 22, Ink, bold: true);
    private readonly Label selectedPhone = Caption("", 10, Muted);
    private readonly Label totalFees = Caption("—", 16, Ink, bold: true);
    private readonly Label totalPaid = Caption("—", 16, Ink, bold: true);
    private readonly Label totalBalance = Caption("—", 16, Accent, bold: true);
    private readonly Label balanceTitle = Caption("Kalan borç", 10, Muted);
    private readonly TabControl records = new() { Dock = DockStyle.Fill };
    private readonly Button addLesson = ActionButton("Ders ekle", primary: true);
    private readonly Button addPayment = ActionButton("Ödeme ekle", primary: true);
    private readonly Button editStudent = ActionButton("Düzenle");
    private readonly Button deleteStudent = ActionButton("Sil");
    private bool refreshing;

    public MainForm(LocalStore store)
    {
        this.store = store;
        Text = "Özel Ders Takip";
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new Size(1090, 660);
        MinimumSize = new Size(900, 590);
        AutoScaleMode = AutoScaleMode.Font;
        Font = new Font("Segoe UI", 10);
        BackColor = Background;
        ForeColor = Ink;

        var root = new GlassPanel
        {
            Dock = DockStyle.Fill, ColumnCount = 2, RowCount = 2, IsBackdrop = true, Padding = new Padding(22)
        };
        root.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 254));
        root.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
        root.RowStyles.Add(new RowStyle(SizeType.Absolute, 70));
        root.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
        var title = Caption("Özel Ders Takip", 26, Ink, bold: true);
        title.Margin = new Padding(0, 0, 0, 16);
        root.Controls.Add(title, 0, 0);
        root.SetColumnSpan(title, 2);
        root.Controls.Add(StudentPanel(), 0, 1);
        root.Controls.Add(DetailPanel(), 1, 1);
        Controls.Add(root);

        search.TextChanged += (_, _) => RefreshStudents(SelectedStudent?.Id);
        students.CurrentCellChanged += (_, _) =>
        {
            if (!refreshing)
                RefreshDetails();
        };
        students.CellDoubleClick += (_, e) =>
        {
            if (e.RowIndex >= 0)
                EditStudent(SelectedStudent);
        };
        RefreshStudents();
    }

    private Student? SelectedStudent => students.CurrentRow?.Tag as Student;

    private Control StudentPanel()
    {
        var panel = new GlassPanel
        {
            Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 5, Padding = new Padding(14),
            BackColor = Color.Transparent, Margin = new Padding(0, 0, 14, 0)
        };
        panel.RowStyles.Add(new RowStyle(SizeType.Absolute, 36));
        panel.RowStyles.Add(new RowStyle(SizeType.Absolute, 37));
        panel.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
        panel.RowStyles.Add(new RowStyle(SizeType.Absolute, 44));
        panel.RowStyles.Add(new RowStyle(SizeType.Absolute, 42));
        panel.Controls.Add(Caption("Öğrenciler", 14, Ink, bold: true), 0, 0);
        panel.Controls.Add(search, 0, 1);
        students.ColumnHeadersVisible = false;
        panel.Controls.Add(students, 0, 2);
        var addStudent = ActionButton("Öğrenci ekle", primary: true);
        addStudent.Dock = DockStyle.Fill;
        addStudent.Click += (_, _) => EditStudent(null);
        editStudent.Click += (_, _) => EditStudent(SelectedStudent);
        deleteStudent.Click += (_, _) => DeleteStudent();
        panel.Controls.Add(addStudent, 0, 3);
        panel.Controls.Add(Actions(editStudent, deleteStudent), 0, 4);
        return panel;
    }

    private Control DetailPanel()
    {
        var panel = new GlassPanel
        {
            Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 4, Padding = new Padding(18),
            BackColor = Color.Transparent, Margin = Padding.Empty
        };
        panel.RowStyles.Add(new RowStyle(SizeType.Absolute, 44));
        panel.RowStyles.Add(new RowStyle(SizeType.Absolute, 30));
        panel.RowStyles.Add(new RowStyle(SizeType.Absolute, 94));
        panel.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
        panel.Controls.Add(selectedName, 0, 0);
        panel.Controls.Add(selectedPhone, 0, 1);
        var totals = new TableLayoutPanel { BackColor = Color.Transparent, Dock = DockStyle.Fill, ColumnCount = 3, RowCount = 1 };
        totals.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 33.33f));
        totals.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 33.33f));
        totals.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 33.34f));
        totals.Controls.Add(TotalCard(Caption("Ders ücreti toplamı", 10, Muted), totalFees), 0, 0);
        totals.Controls.Add(TotalCard(Caption("Alınan ödeme", 10, Muted), totalPaid), 1, 0);
        totals.Controls.Add(TotalCard(balanceTitle, totalBalance), 2, 0);
        panel.Controls.Add(totals, 0, 2);

        records.TabPages.Add(RecordPage("Dersler", lessons, addLesson,
            () => EditLesson(null), () => EditLesson(lessons.CurrentRow?.Tag as Lesson), DeleteLesson));
        records.TabPages.Add(RecordPage("Ödemeler", payments, addPayment,
            () => EditPayment(null), () => EditPayment(payments.CurrentRow?.Tag as Payment), DeletePayment));
        panel.Controls.Add(records, 0, 3);
        return panel;
    }

    private static TabPage RecordPage(string title, DataGridView grid, Button add,
        Action create, Action edit, Action remove)
    {
        var page = new TabPage(title) { BackColor = Color.White, Padding = new Padding(8) };
        var layout = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 2 };
        layout.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
        layout.RowStyles.Add(new RowStyle(SizeType.Absolute, 46));
        var editButton = ActionButton("Düzenle");
        var deleteButton = ActionButton("Sil");
        add.Click += (_, _) => create();
        editButton.Click += (_, _) => edit();
        deleteButton.Click += (_, _) => remove();
        grid.CurrentCellChanged += (_, _) =>
            editButton.Enabled = deleteButton.Enabled = grid.CurrentRow is not null;
        grid.CellDoubleClick += (_, e) =>
        {
            if (e.RowIndex >= 0)
                edit();
        };
        editButton.Enabled = deleteButton.Enabled = false;
        layout.Controls.Add(grid, 0, 0);
        layout.Controls.Add(Actions(add, editButton, deleteButton), 0, 1);
        page.Controls.Add(layout);
        return page;
    }

    private static FlowLayoutPanel Actions(params Button[] buttons)
    {
        var actions = new FlowLayoutPanel { BackColor = Color.Transparent, Dock = DockStyle.Fill, WrapContents = false };
        actions.Controls.AddRange(buttons);
        return actions;
    }

    private static Control TotalCard(Label label, Label value)
    {
        var card = new GlassPanel
        {
            Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 2, Padding = new Padding(9, 5, 8, 5),
            Margin = new Padding(3, 4, 6, 10), BackColor = Color.Transparent
        };
        card.RowStyles.Add(new RowStyle(SizeType.Absolute, 26));
        card.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
        card.Controls.Add(label, 0, 0);
        card.Controls.Add(value, 0, 1);
        return card;
    }

    private static Label Caption(string text, float size, Color color, bool bold = false) => new()
    {
        BackColor = Color.Transparent, Text = text, TextAlign = ContentAlignment.MiddleLeft, Dock = DockStyle.Fill,
        ForeColor = color, AutoEllipsis = true, Font = new Font("Segoe UI", size, bold ? FontStyle.Bold : FontStyle.Regular)
    };

    internal static Button ActionButton(string text, bool primary = false)
    {
        var button = new AnimatedButton
        {
            Text = text, AutoSize = true, Height = 32, Padding = new Padding(8, 0, 8, 0),
            FlatStyle = FlatStyle.Flat, BackColor = primary ? Accent : Background,
            ForeColor = primary ? Color.White : Ink, Cursor = Cursors.Hand
        };
        button.FlatAppearance.BorderSize = 0;
        return button;
    }

    private static DataGridView Grid(params string[] headers)
    {
        var grid = new DataGridView
        {
            Dock = DockStyle.Fill, ReadOnly = true, MultiSelect = false, RowHeadersVisible = false,
            AllowUserToAddRows = false, AllowUserToDeleteRows = false, AllowUserToResizeRows = false,
            SelectionMode = DataGridViewSelectionMode.FullRowSelect, BorderStyle = BorderStyle.None,
            BackgroundColor = Color.FromArgb(244, 250, 252), AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.Fill,
            CellBorderStyle = DataGridViewCellBorderStyle.SingleHorizontal, GridColor = Background,
            EnableHeadersVisualStyles = false, ColumnHeadersHeight = 34
        };
        grid.DefaultCellStyle.BackColor = Color.FromArgb(247, 252, 252);
        grid.AlternatingRowsDefaultCellStyle.BackColor = Color.FromArgb(233, 244, 248);
        grid.RowTemplate.Height = 35;
        grid.ColumnHeadersDefaultCellStyle.BackColor = Background;
        grid.ColumnHeadersDefaultCellStyle.ForeColor = Ink;
        grid.DefaultCellStyle.SelectionBackColor = Color.FromArgb(211, 239, 234);
        grid.DefaultCellStyle.SelectionForeColor = Ink;
        grid.DefaultCellStyle.Padding = new Padding(5, 0, 5, 0);
        foreach (string header in headers)
            grid.Columns.Add(new DataGridViewTextBoxColumn { HeaderText = header, SortMode = DataGridViewColumnSortMode.NotSortable });
        return grid;
    }

    private void RefreshStudents(Guid? selectedId = null)
    {
        refreshing = true;
        students.Rows.Clear();
        string filter = search.Text.Trim();
        foreach (Student student in store.Data.Students.OrderBy(student => student.Name, StringComparer.CurrentCultureIgnoreCase))
        {
            if (!student.Name.Contains(filter, StringComparison.CurrentCultureIgnoreCase)
                && !student.Phone.Contains(filter, StringComparison.Ordinal))
                continue;
            int index = students.Rows.Add(student.Name);
            students.Rows[index].Tag = student;
            if (student.Id == selectedId)
                students.CurrentCell = students.Rows[index].Cells[0];
        }
        if (students.CurrentCell is null && students.Rows.Count > 0)
            students.CurrentCell = students.Rows[0].Cells[0];
        refreshing = false;
        RefreshDetails();
    }

    private void RefreshDetails()
    {
        lessons.Rows.Clear();
        payments.Rows.Clear();
        Student? student = SelectedStudent;
        bool selected = student is not null;
        addLesson.Enabled = addPayment.Enabled = editStudent.Enabled = deleteStudent.Enabled = selected;
        selectedName.Text = student?.Name ?? "Öğrenci seç";
        selectedPhone.Text = student?.Phone ?? "";
        balanceTitle.Text = "Kalan borç";
        if (student is null)
        {
            totalFees.Text = totalPaid.Text = totalBalance.Text = "—";
            return;
        }

        var totals = store.Data.Totals(student.Id);
        totalFees.Text = Money(totals.Fees);
        totalPaid.Text = Money(totals.Paid);
        totalBalance.Text = Money(Math.Abs(totals.Balance));
        if (totals.Balance < 0)
            balanceTitle.Text = "Fazla ödeme";

        foreach (Lesson lesson in store.Data.Lessons.Where(lesson => lesson.StudentId == student.Id).OrderByDescending(lesson => lesson.Date))
        {
            int index = lessons.Rows.Add(lesson.Date.ToString("dd.MM.yyyy"), lesson.Subject, Money(lesson.Fee));
            lessons.Rows[index].Tag = lesson;
        }
        foreach (Payment payment in store.Data.Payments.Where(payment => payment.StudentId == student.Id).OrderByDescending(payment => payment.Date))
        {
            int index = payments.Rows.Add(payment.Date.ToString("dd.MM.yyyy"), Money(payment.Amount), payment.Note);
            payments.Rows[index].Tag = payment;
        }
        if (lessons.Rows.Count > 0)
            lessons.CurrentCell = lessons.Rows[0].Cells[0];
        if (payments.Rows.Count > 0)
            payments.CurrentCell = payments.Rows[0].Cells[0];
    }

    private static string Money(decimal amount) => $"{amount:N2} ₺";

    private void EditStudent(Student? existing)
    {
        using var dialog = new EditDialog(existing is null ? "Öğrenci ekle" : "Öğrenciyi düzenle");
        var name = dialog.TextField("Ad soyad", existing?.Name ?? "");
        var phone = dialog.TextField("Telefon (isteğe bağlı)", existing?.Phone ?? "", 40);
        if (!dialog.Confirm(this, () => string.IsNullOrWhiteSpace(name.Text) ? "Öğrenci adını gir." : null))
            return;
        var student = new Student(existing?.Id ?? Guid.NewGuid(), name.Text.Trim(), phone.Text.Trim());
        Register data = store.Data;
        Student[] updated = existing is null
            ? [.. data.Students, student]
            : data.Students.Select(item => item.Id == student.Id ? student : item).ToArray();
        if (Save(data with { Students = updated }))
        {
            if (!student.Name.Contains(search.Text.Trim(), StringComparison.CurrentCultureIgnoreCase)
                && !student.Phone.Contains(search.Text.Trim(), StringComparison.Ordinal))
                search.Clear();
            RefreshStudents(student.Id);
        }
    }

    private void EditLesson(Lesson? existing)
    {
        if (SelectedStudent is not Student student)
            return;
        using var dialog = new EditDialog(existing is null ? "Ders ekle" : "Dersi düzenle");
        var date = dialog.DateField("Ders tarihi", existing?.Date ?? DateTime.Today);
        var subject = dialog.TextField("Konu", existing?.Subject ?? "");
        var fee = dialog.AmountField("Ders ücreti (₺)", existing?.Fee ?? 0);
        if (!dialog.Confirm(this, () => string.IsNullOrWhiteSpace(subject.Text) ? "Ders konusunu gir." : null))
            return;
        var lesson = new Lesson(existing?.Id ?? Guid.NewGuid(), student.Id, date.Value.Date, subject.Text.Trim(), fee.Value);
        Register data = store.Data;
        Lesson[] updated = existing is null
            ? [.. data.Lessons, lesson]
            : data.Lessons.Select(item => item.Id == lesson.Id ? lesson : item).ToArray();
        if (Save(data with { Lessons = updated }))
            RefreshDetails();
    }

    private void EditPayment(Payment? existing)
    {
        if (SelectedStudent is not Student student)
            return;
        using var dialog = new EditDialog(existing is null ? "Ödeme ekle" : "Ödemeyi düzenle");
        var date = dialog.DateField("Ödeme tarihi", existing?.Date ?? DateTime.Today);
        var amount = dialog.AmountField("Tutar (₺)", existing?.Amount ?? 0.01m, minimum: 0.01m);
        var note = dialog.TextField("Not (isteğe bağlı)", existing?.Note ?? "");
        if (!dialog.Confirm(this, () => null))
            return;
        var payment = new Payment(existing?.Id ?? Guid.NewGuid(), student.Id, date.Value.Date, amount.Value, note.Text.Trim());
        Register data = store.Data;
        Payment[] updated = existing is null
            ? [.. data.Payments, payment]
            : data.Payments.Select(item => item.Id == payment.Id ? payment : item).ToArray();
        if (Save(data with { Payments = updated }))
            RefreshDetails();
    }

    private void DeleteStudent()
    {
        if (SelectedStudent is not Student student
            || !ConfirmDeletion($"{student.Name} için öğrenci, ders ve ödeme kayıtları silinsin mi?"))
            return;
        Register data = store.Data;
        if (Save(new Register(
            data.Students.Where(item => item.Id != student.Id).ToArray(),
            data.Lessons.Where(item => item.StudentId != student.Id).ToArray(),
            data.Payments.Where(item => item.StudentId != student.Id).ToArray())))
            RefreshStudents();
    }

    private void DeleteLesson()
    {
        if (lessons.CurrentRow?.Tag is not Lesson lesson || !ConfirmDeletion("Seçili ders silinsin mi?"))
            return;
        Register data = store.Data;
        if (Save(data with { Lessons = data.Lessons.Where(item => item.Id != lesson.Id).ToArray() }))
            RefreshDetails();
    }

    private void DeletePayment()
    {
        if (payments.CurrentRow?.Tag is not Payment payment || !ConfirmDeletion("Seçili ödeme silinsin mi?"))
            return;
        Register data = store.Data;
        if (Save(data with { Payments = data.Payments.Where(item => item.Id != payment.Id).ToArray() }))
            RefreshDetails();
    }

    private bool ConfirmDeletion(string message) =>
        MessageBox.Show(this, message, "Kaydı sil", MessageBoxButtons.YesNo,
            MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) == DialogResult.Yes;

    private bool Save(Register data)
    {
        try
        {
            store.Save(data);
            return true;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
            MessageBox.Show(this, $"Kayıt kaydedilemedi.\n\n{error.Message}", Text,
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            return false;
        }
    }
}
