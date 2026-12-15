using System.Text;

namespace Chassidus.Downloader.Catalog;

/// <summary>
/// A C# port of the sites' search normalizer, <c>sites/packages/data/src/normalize.ts</c>, so a word finds the same
/// recordings here as in the archive's search box. Keep the two in step; the tests pin the same cases.
/// Steps: NFKD; maqaf, dashes, slashes, brackets and commas to spaces; nikud and cantillation (U+0591–U+05C7), Latin
/// combining marks and every geresh/gershayim/quote form removed; final letters folded and the Yiddish ligatures
/// spelled out; Latin lower-cased; spaces collapsed and trimmed.
/// </summary>
public static class TextNormalizer
{
    public static string Normalize(string text)
    {
        var d = text.Normalize(NormalizationForm.FormKD);
        var sb = new StringBuilder(d.Length);
        var space = false;
        foreach (var ch in d)
        {
            if (IsSpace(ch))
            {
                space = sb.Length > 0;
                continue;
            }
            if (IsDropped(ch)) continue;
            if (space)
            {
                sb.Append(' ');
                space = false;
            }
            switch (ch)
            {
                case 'ך': sb.Append('כ'); break;
                case 'ם': sb.Append('מ'); break;
                case 'ן': sb.Append('נ'); break;
                case 'ף': sb.Append('פ'); break;
                case 'ץ': sb.Append('צ'); break;
                case 'װ': sb.Append("וו"); break;
                case 'ױ': sb.Append("וי"); break;
                case 'ײ': sb.Append("יי"); break;
                default: sb.Append(char.ToLowerInvariant(ch)); break;
            }
        }
        return sb.ToString();
    }

    /// <summary>A query's words after <see cref="Normalize"/>, duplicates removed, in order.</summary>
    public static string[] QueryWords(string query)
    {
        var n = Normalize(query);
        return n.Length == 0 ? [] : n.Split(' ').Distinct(StringComparer.Ordinal).ToArray();
    }

    private static bool IsSpace(char c) =>
        char.IsWhiteSpace(c)
        || c is '־' or '-' or '/' or '\\' or '(' or ')' or '[' or ']' or '{' or '}' or ',' or '−'
        || c is >= '‐' and <= '―';

    private static bool IsDropped(char c) =>
        c is >= '֑' and <= 'ׇ'
        || c is >= '̀' and <= 'ͯ'
        || c is '\'' or '"' or '`' or '׳' or '״' or '′' or '″'
        || c is >= '‘' and <= '‟';
}
