import { useEffect, useState, type RefObject } from 'react';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { ListBullets } from '@phosphor-icons/react/dist/csr/ListBullets';
import './article-contents.css';

interface Entry {
  element: HTMLElement;
  label: string;
  sub: boolean;
  parent: number;
}
interface ContentsProps {
  body: RefObject<HTMLElement | null>;
  revision: string;
}
function useOutline({ body, revision }: ContentsProps) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [active, setActive] = useState(0);
  useEffect(() => {
    const article = body.current;
    if (!article) return;
    const pane = article.closest('.artifact-scroll') ?? document.scrollingElement;
    if (!pane) return;
    const headings = Array.from(article.querySelectorAll<HTMLElement>(':scope > h2, :scope > h3'));
    let parent = -1;
    const outline = headings
      .map((element, index) => {
        element.id = 'article-heading-' + (index + 1);
        if (element.tagName === 'H2') parent = index;
        return {
          parent,
          element,
          label: element.textContent?.trim() ?? '',
          sub: element.tagName === 'H3',
        };
      })
      .filter((entry) => entry.label);
    const measure = () => {
      setEntries(
        outline.length >= 3 && article.offsetHeight > pane.clientHeight * 1.5 ? outline : [],
      );
    };
    const track = () => {
      const top = pane.getBoundingClientRect().top + 64;
      setActive(
        Math.max(
          0,
          outline.reduce(
            (last, { element }, i) => (element.getBoundingClientRect().top <= top ? i : last),
            -1,
          ),
        ),
      );
    };
    if (outline.length < 3) {
      const frame = requestAnimationFrame(measure);
      return () => cancelAnimationFrame(frame);
    }
    const observer = new ResizeObserver(() => {
      measure();
      track();
    });
    observer.observe(article);
    observer.observe(pane);
    const scrolling = pane === document.scrollingElement ? window : pane;
    scrolling.addEventListener('scroll', track, { passive: true });
    measure();
    track();
    return () => {
      observer.disconnect();
      scrolling.removeEventListener('scroll', track);
    };
  }, [body, revision]);
  return { entries, active };
}
export function ArticleContents(props: ContentsProps) {
  const { entries, active } = useOutline(props);
  if (!entries.length) return null;
  const chapter = entries.reduce((last, entry, i) => (i <= active && !entry.sub ? i : last), -1);
  const jump = (entry: Entry) => {
    entry.element.scrollIntoView({ block: 'start' });
    entry.element.tabIndex = -1;
    entry.element.focus({ preventScroll: true });
  };
  return (
    <>
      <aside className="article-outline">
        <nav aria-label="文章目录">
          <strong>目录</strong>
          {entries.map((entry, index) => {
            if (entries.length > 10 && entry.sub && entry.parent !== chapter) return null;
            return (
              <button
                key={entry.element.id}
                data-sub={entry.sub || undefined}
                aria-current={active === index ? 'location' : undefined}
                onClick={() => jump(entry)}
              >
                {entry.label}
              </button>
            );
          })}
        </nav>
      </aside>
      <Menu.Root>
        <Menu.Trigger className="outline-trigger">
          <ListBullets />
          目录
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            className="data-menu outline-menu"
            align="end"
            collisionPadding={12}
            onCloseAutoFocus={(event) => {
              if (document.activeElement?.matches('#body > h2, #body > h3')) event.preventDefault();
            }}
          >
            {entries.map((entry, index) => (
              <Menu.Item
                key={entry.element.id}
                data-sub={entry.sub || undefined}
                aria-current={active === index ? 'location' : undefined}
                onSelect={() => jump(entry)}
              >
                {entry.label}
              </Menu.Item>
            ))}
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
    </>
  );
}
