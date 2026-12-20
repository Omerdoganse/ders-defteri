using System.Drawing.Drawing2D;

namespace OzelDersTakip;

sealed class GlassPanel : TableLayoutPanel
{
    [System.ComponentModel.DefaultValue(false)]
    internal bool IsBackdrop { get; init; }

    public GlassPanel()
    {
        DoubleBuffered = true;
        ResizeRedraw = true;
        BackColor = Color.Transparent;
    }

    protected override void OnPaintBackground(PaintEventArgs e)
    {
        if (Width < 2 || Height < 2)
            return;
        var g = e.Graphics;
        if (IsBackdrop)
        {
            using var baseColor = new LinearGradientBrush(ClientRectangle,
                Color.FromArgb(157, 208, 218), Color.FromArgb(196, 183, 224), 25f);
            g.FillRectangle(baseColor, ClientRectangle);
            Glow(g, new Rectangle(-Width / 4, -Height / 2, Width, Height * 3 / 2), Color.FromArgb(202, 248, 231));
            Glow(g, new Rectangle(Width / 3, Height / 4, Width, Height), Color.FromArgb(155, 194, 232));
            return;
        }
        base.OnPaintBackground(e);
        

        using var shape = new GraphicsPath();
        var bounds = new Rectangle(1, 1, Width - 2, Height - 2);
        int radius = Math.Min(16, Math.Min(bounds.Width, bounds.Height) / 2);
        if (radius < 1)
            return;
        var state = g.Save();
        g.SmoothingMode = SmoothingMode.AntiAlias;
        shape.AddRoundedRectangle(bounds, new Size(radius, radius));
        using var glaze = new LinearGradientBrush(bounds,
            Color.FromArgb(205, 255, 255, 255), Color.FromArgb(94, 241, 249, 255), 58f);
        using var rim = new Pen(Color.FromArgb(220, Color.White), 1.6f);
        g.FillPath(glaze, shape);
        g.DrawPath(rim, shape);
        g.Restore(state);
    }

    private static void Glow(Graphics g, Rectangle area, Color color)
    {
        using var path = new GraphicsPath();
        path.AddEllipse(area);
        using var glow = new PathGradientBrush(path)
        {
            CenterColor = color, SurroundColors = [Color.FromArgb(0, color)]
        };
        g.FillPath(glow, path);
    }
}
