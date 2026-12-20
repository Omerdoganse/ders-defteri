using System.Text.Json;

namespace OzelDersTakip;

record Student(Guid Id, string Name, string Phone);
record Lesson(Guid Id, Guid StudentId, DateTime Date, string Subject, decimal Fee);
record Payment(Guid Id, Guid StudentId, DateTime Date, decimal Amount, string Note);

record Register(Student[] Students, Lesson[] Lessons, Payment[] Payments)
{
    public (decimal Fees, decimal Paid, decimal Balance) Totals(Guid studentId)
    {
        decimal fees = Lessons.Where(lesson => lesson.StudentId == studentId).Sum(lesson => lesson.Fee);
        decimal paid = Payments.Where(payment => payment.StudentId == studentId).Sum(payment => payment.Amount);
        return (fees, paid, fees - paid);
    }
}

sealed class LocalStore
{
    private static readonly JsonSerializerOptions JsonOptions = new() { WriteIndented = true };
    private readonly string folder;
    private readonly string file;

    public LocalStore(string folder)
    {
        this.folder = folder;
        file = Path.Combine(folder, "kayitlar.json");
        try
        {
            using var input = File.OpenRead(file);
            Data = JsonSerializer.Deserialize<Register>(input, JsonOptions)
                ?? throw new JsonException("Kayıt dosyası boş.");
            if (Data.Students is null || Data.Lessons is null || Data.Payments is null)
                throw new JsonException("Kayıt dosyasındaki listeler eksik.");
        }
        catch (Exception error) when (error is FileNotFoundException or DirectoryNotFoundException)
        {
            Data = new Register([], [], []);
        }
    }

    public Register Data { get; private set; }

    public void Save(Register updated)
    {
        Directory.CreateDirectory(folder);
        string temporaryFile = Path.Combine(folder, "kayitlar.tmp");
        using (var output = new FileStream(temporaryFile, FileMode.Create, FileAccess.Write, FileShare.None))
        {
            JsonSerializer.Serialize(output, updated, JsonOptions);
            output.Flush(flushToDisk: true);
        }

        File.Move(temporaryFile, file, overwrite: true);
        Data = updated;
    }
}
