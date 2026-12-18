import { memo } from "react";
import styles from "./chat.module.css";

function reveal(text: string, heading: boolean, delay: number) {
  const segmenter = heading && typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
  // Keep whitespace in text nodes so wrapping, copying and selection stay native.
  const words = text.split(/(\s+)/u);
  // Limit simultaneous blur layers, including for very long responses.
  if (words.length > 241) words.splice(240, words.length - 240, words.slice(240).join(""));
  const step = Math.min(heading ? 95 : 39, (heading ? 520 : 1780) / Math.ceil(words.length / 2));
  return words.map((word, i) => {
    if (i % 2 || !word) return word;
    const at = delay + Math.round(step * i / 2);
    if (i === 240) return <span key={i} className={styles.tail} style={{ animationDelay: at + "ms" }}>{word}</span>;
    return segmenter ? <span className={styles.word} key={i}>
      {Array.from(segmenter.segment(word), ({segment}, n) =>
        <span key={n} className={styles.focus} style={{ animationDelay: at + Math.min(120, n * 17) + "ms" }}>{segment}</span>)}
    </span> : <span key={i} className={styles.focus} style={{ animationDelay: at + "ms" }}>{word}</span>;
  });
}

export const ReadingText = memo(function ReadingText({ answer, fresh, finish }: {
  answer: string; fresh: boolean; finish: () => void;
}) {
  // Preserve the provider text, including any punctuation and paragraph breaks.
  const first = answer.match(/^([^\n]{3,67}?(?:[.?!。？！](?=\s|$)|(?=\n|$)))/u)?.[0] ?? "";
  const title = first && !/\b(?:Dr|Mr|Mrs|Ms|e\.g|i\.e)\.$/iu.test(first) ? first : "";
  const body = answer.slice(title.length).trimStart();
  const parts = (text: string, heading: boolean) => fresh
    ? <><span className="sr-only">{text}</span><span aria-hidden="true">
        {reveal(text, heading, !heading && title ? 510 : 0)}
      </span></>
    : text;

  return <div className={styles.answer} onClick={fresh ? finish : undefined}>
    {title && <p className={styles.headline}>{parts(title, true)}</p>}
    {body && <p className={title ? undefined : styles.lead}>{parts(body, false)}</p>}
  </div>;
});
