import { useEffect, useRef } from 'react';

type Workspace = {
  id: string;
  label: string;
  destinations: [route: string, destination: string][];
};

type Variant = 'sidebar' | 'topbar';

const WORKSPACES: Workspace[] = [
  {
    id: 'operation',
    label: 'Operation',
    destinations: [
      ['operation', 'Overview'],
      ['now', 'Activity'],
      ['runs', 'Runs'],
      ['workflow', 'Workflow'],
      ['agent-memory', 'Agent + Memory'],
    ],
  },
  {
    id: 'knowledge',
    label: 'Knowledge',
    destinations: [
      ['knowledge', 'Knowledge home'],
      ['specs', 'Specs'],
      ['memory', 'Memory'],
      ['skills', 'Skills'],
    ],
  },
  {
    id: 'settings',
    label: 'Settings',
    destinations: [['settings', 'Settings']],
  },
];

// Full literal class strings only: Tailwind scans source text, so no template-built class names.
const DEFAULT_ASIDE = 'sticky top-4 min-h-[calc(100dvh-11rem)] py-[1.15rem] px-[0.9rem] [@media(max-width:840px)]:static [@media(max-width:840px)]:min-h-0 [@media(max-width:840px)]:mb-[0.8rem] [@media(max-width:840px)]:pt-[0.8rem] [@media(max-width:840px)]:px-[0.65rem] [@media(max-width:840px)]:pb-[0.55rem]';
const TOPBAR_ASIDE = 'static flex items-stretch gap-[1.25rem] min-h-0 m-0 mb-[0.8rem] py-[0.7rem] px-[0.9rem] [@media(max-width:840px)]:flex-col [@media(max-width:840px)]:gap-[0.65rem] [@media(max-width:840px)]:w-full [@media(max-width:840px)]:pt-[0.8rem] [@media(max-width:840px)]:px-[0.65rem] [@media(max-width:840px)]:pb-[0.55rem] min-[761px]:[main.app-main:has(#agent-memory-title)>&]:mb-[0.4rem] min-[761px]:[main.app-main:has(#agent-memory-title)>&]:py-[0.4rem] min-[761px]:[main.app-main:has(#agent-memory-title)>&]:px-[0.7rem]';
const ASIDE_SHARED = 'min-w-0 self-stretch border border-rail bg-rail text-rail-ink';
const DEFAULT_BRAND = 'flex items-center gap-[0.7rem] pt-[0.05rem] pb-[1rem] border-b border-rail-rule mb-[1rem] [@media(max-width:840px)]:pb-[0.65rem] [@media(max-width:840px)]:mb-[0.45rem]';
const TOPBAR_BRAND = 'flex items-center gap-[0.7rem] flex-[0_0_auto] self-center m-0 pt-0 pr-[1.25rem] pb-0 pl-0 border-0 border-r border-rail-rule [@media(max-width:840px)]:self-start [@media(max-width:840px)]:pr-0 [@media(max-width:840px)]:pb-[0.55rem] [@media(max-width:840px)]:border-r-0 [@media(max-width:840px)]:border-b [@media(max-width:840px)]:border-rail-rule';
const DEFAULT_MARK = 'flex-[0_0_2.25rem] w-[2.25rem] h-[2.25rem] overflow-visible [@media(max-width:840px)]:flex-[0_0_1.9rem] [@media(max-width:840px)]:w-[1.9rem] [@media(max-width:840px)]:h-[1.9rem]';
const TOPBAR_MARK = 'flex-[0_0_2rem] w-[2rem] h-[2rem] overflow-visible';
const DEFAULT_LABEL = 'm-0 mb-[0.55rem] font-mono font-[500] text-[0.6rem] leading-[normal] tracking-[0.1em] uppercase text-rail-muted [@media(max-width:840px)]:hidden';
const DEFAULT_NAV = 'flex flex-col gap-[0.55rem] [counter-reset:fieldstation-destination] [@media(max-width:840px)]:flex-row [@media(max-width:840px)]:flex-nowrap [@media(max-width:840px)]:max-w-full [@media(max-width:840px)]:overflow-x-auto [@media(max-width:840px)]:[overscroll-behavior-inline:contain] [@media(max-width:840px)]:[scrollbar-width:thin] [@media(min-width:376px)_and_(max-width:840px)]:p-[0.25rem] [@media(max-width:375px)]:p-[0.3rem_0.5rem]';
const TOPBAR_NAV = 'flex flex-1 min-w-0 flex-row items-stretch justify-start gap-[1.35rem] [counter-reset:fieldstation-destination] [@media(max-width:840px)]:w-full [@media(max-width:840px)]:max-w-full [@media(max-width:840px)]:flex-nowrap [@media(max-width:840px)]:overflow-x-auto [@media(max-width:840px)]:overflow-y-hidden [@media(max-width:840px)]:[overscroll-behavior-inline:contain] [@media(max-width:840px)]:[scrollbar-width:thin] [@media(max-width:840px)]:p-[0.25rem] [@media(max-width:375px)]:p-[0.3rem_0.5rem_0.25rem]';
const DEFAULT_GROUP = '[@media(max-width:840px)]:flex-[0_0_auto] [&+&]:mt-[0.15rem] [&+&]:border-t [&+&]:border-rail-rule [&+&]:pt-[0.55rem] [@media(max-width:840px)]:[&+&]:mt-0 [@media(max-width:840px)]:[&+&]:border-t-0 [@media(max-width:840px)]:[&+&]:border-l [@media(max-width:840px)]:[&+&]:border-rail-rule [@media(max-width:840px)]:[&+&]:pt-0 [@media(max-width:840px)]:[&+&]:pl-[0.55rem]';
const TOPBAR_GROUP = 'min-w-0 [@media(max-width:840px)]:flex-[0_0_auto] [&+&]:m-0 [&+&]:border-0 [&+&]:border-l [&+&]:border-rail-rule [&+&]:pt-0 [&+&]:pr-0 [&+&]:pb-0 [&+&]:pl-[1.1rem] [@media(max-width:840px)]:[&+&]:pl-[0.75rem]';
const DEFAULT_TITLE = 'm-0 mb-[0.2rem] pl-[0.55rem] font-mono font-[500] text-[0.61rem] leading-[normal] tracking-[0.08em] uppercase text-rail-muted [@media(max-width:840px)]:pl-[0.35rem]';
const TOPBAR_TITLE = 'm-0 mb-[0.2rem] p-0 font-mono font-[500] text-[0.62rem] leading-[normal] tracking-[0.08em] uppercase text-rail-muted';
const DEFAULT_LIST = 'm-0 p-0 list-none flex flex-col gap-[0.12rem] [&_li]:min-w-0 [@media(max-width:840px)]:flex-row [@media(max-width:840px)]:gap-0';
const TOPBAR_LIST = 'm-0 p-0 list-none flex flex-row flex-nowrap gap-[0.15rem] [&_li]:min-w-0 [@media(max-width:840px)]:w-max';
const BTN_SHARED = 'flex items-center gap-[0.7rem] min-w-0 text-left font-display leading-[normal] cursor-pointer text-rail-ink [counter-increment:fieldstation-destination]';
const DEFAULT_BTN = 'w-full min-h-[2.75rem] border-0 border-l-2 py-[0.45rem] px-[0.5rem] text-[0.74rem] uppercase tracking-[0.055em] before:content-[counter(fieldstation-destination,decimal-leading-zero)] before:flex-[0_0_1.5rem] before:font-mono before:font-normal before:text-[0.62rem] before:leading-[normal] before:text-rail-muted before:[font-variant-numeric:tabular-nums] [@media(max-width:840px)]:flex-[0_0_auto] [@media(max-width:840px)]:w-auto [@media(max-width:840px)]:border-l-0 [@media(max-width:840px)]:border-b-2 [@media(max-width:840px)]:border-r [@media(max-width:840px)]:border-r-rail-rule [@media(min-width:376px)_and_(max-width:840px)]:py-[0.45rem] [@media(min-width:376px)_and_(max-width:840px)]:px-[0.7rem] [@media(max-width:840px)]:whitespace-nowrap [@media(max-width:840px)]:before:[flex-basis:auto] [@media(max-width:375px)]:text-[0.72rem] [@media(max-width:375px)]:py-[0.3rem] [@media(max-width:375px)]:px-[0.6rem]';
const DEFAULT_BTN_ON = 'border-l-[var(--guarana)] bg-rail-active font-bold [@media(max-width:840px)]:border-b-[var(--guarana)]';
const DEFAULT_BTN_OFF = 'border-l-transparent bg-transparent font-[500] [@media(max-width:840px)]:border-b-transparent';
const TOPBAR_BTN = 'w-auto min-h-[2.15rem] border-0 border-b-2 py-[0.35rem] px-[0.55rem] whitespace-nowrap text-[0.78rem] tracking-[0] normal-case before:hidden [@media(max-width:840px)]:flex-[0_0_auto]';
const TOPBAR_BTN_ON = 'border-b-[var(--guarana)] bg-rail-active font-bold';
const TOPBAR_BTN_OFF = 'border-b-transparent bg-transparent font-[500]';
const HOVER = 'hover:bg-rail-hover';
const LI = '[@media(max-width:840px)]:[&:last-child>button]:border-r-0';

export function Sidebar({
  active,
  onSelect,
  variant = 'sidebar',
}: {
  active: string;
  onSelect: (route: string) => void;
  variant?: Variant;
}) {
  const topbar = variant === 'topbar';
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (variant !== 'topbar') return;
    const nav = navRef.current;
    if (!nav) return;
    const button = nav.querySelector('[aria-current="page"]');
    if (!(button instanceof HTMLElement)) return;
    const navBounds = nav.getBoundingClientRect();
    const buttonBounds = button.getBoundingClientRect();
    nav.scrollLeft += buttonBounds.left - navBounds.left;
  }, [active, variant]);

  return (
    <aside className={`${ASIDE_SHARED} ${topbar ? TOPBAR_ASIDE : DEFAULT_ASIDE}`} data-variant={variant} aria-label="Dashboard sections">
      <div className={topbar ? TOPBAR_BRAND : DEFAULT_BRAND}>
        <svg className={topbar ? TOPBAR_MARK : DEFAULT_MARK} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
          <path className="fill-none stroke-rail-ink [stroke-width:2] [stroke-linecap:round] [stroke-linejoin:round]" d="M20 15C21 7 27 3 35 3c-1 8-5 13-14 14" />
          <path className="fill-[var(--guarana)] stroke-rail-ink [stroke-width:1.5]" d="M18 13c-7 1-12 7-12 14 0 7 5 11 12 11s13-5 13-12c0-8-5-14-13-13Z" />
          <path className="fill-none stroke-rail [stroke-width:1.5] [stroke-linecap:round]" d="M12 27c4 1 8 4 10 9" />
        </svg>
        <span className="flex min-w-0 flex-col leading-[1.1]">
          <strong className="font-display font-[700] text-[1.05rem] leading-[normal] tracking-[-0.035em] text-rail-ink">guarana</strong>
          <span className="mt-[0.28rem] font-mono font-[500] text-[0.58rem] leading-[normal] tracking-[0.12em] uppercase text-rail-muted">Fieldstation</span>
        </span>
      </div>
      <p className={topbar ? 'hidden' : DEFAULT_LABEL}>Workspaces</p>
      <nav className={topbar ? TOPBAR_NAV : DEFAULT_NAV} aria-label="Dashboard workspaces" ref={navRef}>
        {WORKSPACES.map(({ id, label, destinations }) => (
          <section className={topbar ? TOPBAR_GROUP : DEFAULT_GROUP} key={id} aria-labelledby={`sect-nav-${id}`}>
            <h2 className={topbar ? TOPBAR_TITLE : DEFAULT_TITLE} id={`sect-nav-${id}`}>{label}</h2>
            <ul className={topbar ? TOPBAR_LIST : DEFAULT_LIST}>
              {destinations.map(([route, destination]) => {
                const current = active === route || (route === 'operation' && active === 'overview');
                const stateClass = current
                  ? (topbar ? TOPBAR_BTN_ON : DEFAULT_BTN_ON)
                  : (topbar ? TOPBAR_BTN_OFF : DEFAULT_BTN_OFF);
                // Topbar active overrides hover in legacy CSS, so hover applies only to inactive topbar buttons.
                const hover = !topbar || !current ? HOVER : '';
                return (
                  <li key={route} className={LI}>
                    <button
                      type="button"
                      data-route={route}
                      aria-current={current ? 'page' : undefined}
                      className={`${BTN_SHARED} ${topbar ? TOPBAR_BTN : DEFAULT_BTN} ${stateClass} ${hover}`}
                      onClick={() => onSelect(route)}
                    >
                      {destination}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </nav>
    </aside>
  );
}
