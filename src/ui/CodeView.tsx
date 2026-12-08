import { Fragment } from 'react';

const KW: Record<string, RegExp> = {
  sql: /\b(select|from|where|join|left|inner|on|group|by|order|with|as|and|or|not|case|when|then|else|end|over|partition|avg|sum|count|min|max|coalesce|distinct|union|all|limit|having|abs|lag|lead|row_number|qualify|between|is|null|true|false|in)\b/gi,
  python: /\b(def|return|import|from|as|for|in|if|elif|else|with|class|lambda|and|or|not|None|True|False|yield|try|except|raise)\b/g,
  ts: /\b(const|let|function|return|import|from|export|if|else|for|of|new|type|interface)\b/g,
};

/** Tiny highlighter: comments, strings, numbers, keywords, function calls. No deps. */
export function CodeView({ lang, caption, text }: { lang: 'sql' | 'python' | 'ts'; caption: string; text: string }) {
  const lines = text.replace(/^\n+|\s+$/g, '').split('\n');
  const comment = lang === 'python' ? '#' : lang === 'sql' ? '--' : '//';
  return (
    <div className="code">
      <span className="cap">{caption}</span>
      {lines.map((ln, i) => {
        const ci = ln.indexOf(comment);
        const codePart = ci >= 0 ? ln.slice(0, ci) : ln;
        const cm = ci >= 0 ? ln.slice(ci) : '';
        return (
          <Fragment key={i}>
            {highlight(codePart, KW[lang])}
            {cm && <span className="c">{cm}</span>}
            {'\n'}
          </Fragment>
        );
      })}
    </div>
  );
}

function highlight(s: string, kw: RegExp) {
  const re = new RegExp(`('[^']*'|"[^"]*"|\\b\\d+(?:\\.\\d+)?\\b|${kw.source}|\\b[a-zA-Z_][\\w]*(?=\\())`, 'gi');
  const out: React.ReactNode[] = [];
  let last = 0; let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const t = m[0];
    const cls = /^['"]/.test(t) ? 's' : /^\d/.test(t) ? 'n' : new RegExp(`^(${kw.source})$`, 'i').test(t) ? 'k' : 'f';
    out.push(<span key={m.index} className={cls}>{t}</span>);
    last = m.index + t.length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}
