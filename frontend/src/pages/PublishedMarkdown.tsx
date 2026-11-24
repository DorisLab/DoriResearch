import { TableBlock } from '../../ui/DataView';
import { dataReference } from '../components/chartReference';
import { createContext, useContext } from 'react';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { PublicationContent } from '../publicationContracts';
import type { ResearchHost } from '../types';
import { PublishedImage } from './PublishedImage';
import { ContentBlock } from '../components/ContentBlock';
import { attachmentPath, remarkAttachmentLinks } from '../components/attachmentLinks';
import '../styles/content-blocks.css';

type Source = { content: PublicationContent; host: ResearchHost };
const SourceContext = createContext<Source | null>(null);
function useSource() {
  const source = useContext(SourceContext);
  if (!source) throw new Error('研究正文缺少读取上下文');
  return source;
}

// Stable component types keep loaded images mounted during host/list updates.
const components: Components = {
  h1: function Heading({ children }) {
    const { content } = useSource();
    return children === content.item.title ? null : <h2>{children}</h2>;
  },
  a: function Link({ href, children }) {
    const { content, host } = useSource();
    const path = attachmentPath(
      href,
      content.files.map((file) => file.path),
    );
    return path && host.previewFile ? (
      <button className="text-link" onClick={() => host.previewFile?.(path)}>
        {children}
      </button>
    ) : (
      <span>{children}</span>
    );
  },
  img: function Image({ src, alt }) {
    const { content, host } = useSource();
    return typeof src === 'string' && content.files.some((file) => file.path === src) ? (
      <PublishedImage path={src} alt={alt} host={host} />
    ) : (
      <span>{alt}</span>
    );
  },
  table: function MarkdownTable({ children, node }) {
    const { content, host } = useSource();
    return (
      <TableBlock
        label="研究表格"
        cite={(view) =>
          host.reference(
            dataReference(
              { ...content.item.reference, title: content.item.title },
              'table:body:' + node?.position?.start.line,
              view,
            ),
          )
        }
      >
        <div className="table-scroll" role="region" aria-label="研究数据表" tabIndex={0}>
          <table>{children}</table>
        </div>
      </TableBlock>
    );
  },
  pre: function Code({ children, node }) {
    const { content, host } = useSource();
    const code = node?.children[0];
    if (code?.type === 'element' && code.tagName === 'code') {
      const language = String(code.properties.className ?? '').replace('language-', '');
      const value = code.children
        .map((child) => (child.type === 'text' ? child.value : ''))
        .join('');
      if (['echarts', 'metrics', 'datatable'].includes(language))
        return (
          <ContentBlock
            title={content.item.title}
            locator={'body:' + node?.position?.start.line}
            kind={language}
            value={value}
            reference={content.item.reference}
            host={host}
          />
        );
    }
    return (
      <pre className="code-scroll" tabIndex={0}>
        {children}
      </pre>
    );
  },
};
export function PublishedMarkdown(source: Source) {
  return (
    <SourceContext.Provider value={source}>
      <Markdown
        remarkPlugins={[
          remarkGfm,
          [
            remarkAttachmentLinks,
            {
              paths: source.content.files.map((file) => file.path),
            },
          ],
        ]}
        components={components}
      >
        {source.content.body}
      </Markdown>
    </SourceContext.Provider>
  );
}
