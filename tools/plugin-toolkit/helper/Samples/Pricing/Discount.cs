namespace Contoso.Pricing
{
    public enum Rounding : byte { None, Up }

    /// <summary>Lives on the stack only, so it can never become an object.</summary>
    public ref struct Tally { public int Count; }

    public static class Discount
    {
        public static decimal For(decimal amount) => amount > 1000 ? 0.1m : 0m;
    }
}
