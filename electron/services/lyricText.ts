// Structural labels are removed before estimating timings. Keep actual ad-libs.
const section = /^(?:(?:pre|post)[ -]?)?(?:intro|outro|verse|chorus|bridge|hook|refrain|interlude|instrumental|break(?:down)?|solo|drop|интро|вступление|аутро|оутро|куплет|(?:пред|пре|пост)?припев|рефрен|бридж|переход|проигрыш|соло|инструментал|кода|финал|хук|пауза)(?:\s*(?:\d+|[ivx]+|[xх×]\s*\d+))?(?:\s*[:：–—-]\s*.*)?$/iu;
const meta = /^(?:текст (?:песни|трека)|lyrics (?:for|of)|(?:ar|ti|al|by|offset|re|ve|length|au|la):)/iu;

export function lyricLine(raw: string): string {
  const text = raw.replace(/[\u200b\ufeff]/g, '').replace(/\s+/g,' ').trim()
    .replace(/^\d+\s*contributors?(?:\s*translations?[^\[]*)?(?=\[|$|\s)/i,'')
    .replace(/\[([^\]\n]*)\]/g, (original, label:string) =>
      section.test(label.trim()) || meta.test(label.trim()) || /^\d+:\d+(?:[.:]\d+)?$/.test(label) ? '' : original)
    .replace(/\(([^()\n]*)\)/g, (original, label:string) => section.test(label.trim()) ? '' : original)
    .replace(/\s*\d+Embed$/i,'').trim();
  if (/^(?:you might also like|embed|translations?|read more|lyrics|текст песни\s*[«"].*)$/i.test(text)) return '';
  return text;
}

export function cleanPlain(raw: string): string {
  return raw.replace(/^\s*\d+\s*contributors?[^\n\[]*?Lyrics(?=\s|\[|$)/i, '').split(/\r\n?|\n/).map(lyricLine).filter(Boolean).join('\n');
}
