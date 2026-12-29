import { authoritativeValue } from '../../lib/product-states';

type ProseBlock = { kind: 'paragraph' | 'note'; text: string } | { kind: 'steps'; items: string[] };

function blocks(value: unknown): ProseBlock[] {
  const paragraphs = authoritativeValue(value).split(/\n\s*\n/);
  const result: ProseBlock[] = [];
  for (const text of paragraphs) {
    const match = /^(\d+)\.\s+([\s\S]+)$/.exec(text);
    const preceding = result.at(-1);
    if (match && preceding?.kind === 'steps' && Number(match[1]) === preceding.items.length + 1) {
      preceding.items.push(match[2]);
    } else if (match?.[1] === '1') {
      result.push({kind: 'steps', items: [match[2]]});
    } else if (text.startsWith('Remember: ')) {
      result.push({kind: 'note', text: text.slice('Remember: '.length)});
    } else {
      result.push({kind: 'paragraph', text});
    }
  }
  return result;
}

// The CMS body is plain text, never HTML. Recognize contiguous numbered steps
// and the editorial note without interpreting arbitrary Markdown.
export default function LessonProse({value}: {value: unknown}) {
  return <div className="mt-4 max-w-[68ch] space-y-4 text-pretty text-base leading-7 text-[#C3BBD0]">
    {blocks(value).map((block,index) => {
      if (block.kind === 'steps') return <ol key={index} className="list-decimal space-y-3 pl-6 marker:font-semibold marker:text-[#A995FF]">
        {block.items.map((item,i) => <li key={i} className="whitespace-pre-wrap break-words pl-1">{item}</li>)}
      </ol>;
      if (block.kind === 'note') return <div key={index} role="note" className="rounded-xl border border-violet-300/15 bg-violet-300/5 p-3">
        <p className="text-sm font-semibold text-[#CFC4FF]">Remember</p>
        <p className="mt-1 whitespace-pre-wrap break-words">{block.text}</p>
      </div>;
      return <p key={index} className="whitespace-pre-wrap break-words">{block.text}</p>;
    })}
  </div>;
}
