using System.Diagnostics;
using System.Drawing.Drawing2D;

namespace OzelDersTakip;

sealed class AnimatedButton : Button
{
    private readonly System.Windows.Forms.Timer frames = new() { Interval = 16 };
    private readonly Stopwatch elapsed = new();
    private Point origin;

    public AnimatedButton()
    {
        DoubleBuffered = true;
        frames.Tick += (_, _) =>
        {
            if (elapsed.ElapsedMilliseconds >= 420)
            {
                frames.Stop();
                elapsed.Reset();
            }
            Invalidate();
        };
    }

    private void Pulse(Point point)
    {
        origin = point;
        elapsed.Restart();
        frames.Start();
        Refresh();
    }

    protected override void OnMouseDown(MouseEventArgs e)
    {
        base.OnMouseDown(e);
        if (e.Button == MouseButtons.Left)
            Pulse(e.Location);
    }

    protected override void OnClick(EventArgs e)
    {
        if (!elapsed.IsRunning)
            Pulse(new Point(Width / 2, Height / 2));
        base.OnClick(e);
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        base.OnPaint(e);
        if (!elapsed.IsRunning)
            return;
        double progress = Math.Min(1, elapsed.Elapsed.TotalMilliseconds / 420);
        float radius = 7 + (float)((Width + Height) * (1 - Math.Pow(1 - progress, 2)));
        Color tint = BackColor.GetBrightness() < 0.45f ? Color.White : Color.Teal;
        using var fill = new SolidBrush(Color.FromArgb((int)(104 * (1 - progress)), tint));
        using var edge = new Pen(Color.FromArgb((int)(155 * (1 - progress)), tint), 2);
        e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
        var circle = new RectangleF(origin.X - radius, origin.Y - radius, radius * 2, radius * 2);
        e.Graphics.FillEllipse(fill, circle);
        e.Graphics.DrawEllipse(edge, circle);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) frames.Dispose();
        base.Dispose(disposing);
    }
}
