import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { RowActionMenuPortal, RowActionMenuState } from './RowActionMenuPortal';

export type RowActionTone = 'view' | 'edit' | 'utility' | 'danger';

export interface RowActionMenuItem {
  key: string;
  label: string;
  icon: LucideIcon;
  tone?: RowActionTone;
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
  ariaLabel?: string;
  badge?: string;
  dividerBefore?: boolean;
}

export interface RowActionMenuConfig {
  code: string;
  status?: string;
  items: RowActionMenuItem[];
}

type RowActionMenuPortalModeProps<T> = {
  menu: RowActionMenuState<T> | null;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  onClose: () => void;
  getMenu: (item: T) => RowActionMenuConfig;
  isOpen?: never;
  code?: never;
  status?: never;
  items?: never;
  ariaLabel?: never;
  className?: never;
};

type RowActionMenuInlineModeProps = {
  isOpen: boolean;
  onClose: () => void;
  code: string;
  status?: string;
  items: RowActionMenuItem[];
  ariaLabel?: string;
  className?: string;
  menu?: never;
  scrollContainerRef?: never;
  getMenu?: never;
};

export type RowActionMenuProps<T> =
  | RowActionMenuPortalModeProps<T>
  | RowActionMenuInlineModeProps;

const CARD_CONTAINER_CLASS =
  'w-56 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/90 shadow-lg shadow-slate-900/10 py-1 overflow-hidden origin-top-right transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]';

const ICON_TONE_CLASS: Record<RowActionTone, string> = {
  view: 'text-teal-600 dark:text-teal-400',
  edit: 'text-sky-500 dark:text-sky-400',
  utility: 'text-slate-500 dark:text-slate-400',
  danger: 'text-rose-600 dark:text-rose-400',
};

function RowActionMenuContent({
  code,
  status,
  items,
  onClose,
}: {
  code: string;
  status?: string;
  items: RowActionMenuItem[];
  onClose: () => void;
}) {
  const sections: RowActionMenuItem[][] = [];
  for (const item of items) {
    if (sections.length === 0 || item.dividerBefore) {
      sections.push([item]);
    } else {
      sections[sections.length - 1].push(item);
    }
  }

  return (
    <>
      <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-semibold text-teal-600 dark:text-teal-400 truncate">
          {code}
        </span>
        {status && (
          <span className="text-xs font-medium text-slate-400 dark:text-slate-500 shrink-0 truncate max-w-[110px]">
            {status}
          </span>
        )}
      </div>

      {sections.map((section, idx) => {
        const renderedItems = section.map((item) => {
          const Icon = item.icon;
          const tone: RowActionTone = item.tone ?? 'utility';
          const isDanger = tone === 'danger';

          const rowClass = item.disabled
            ? 'w-full px-3.5 py-2 text-left text-[13px] font-medium text-slate-400 dark:text-slate-500 flex items-center gap-3 cursor-not-allowed opacity-70'
            : isDanger
              ? 'w-full px-3.5 py-2 text-left text-[13px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-3 transition-colors cursor-pointer'
              : 'w-full px-3.5 py-2 text-left text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 flex items-center gap-3 transition-colors cursor-pointer';

          const iconClass = item.disabled
            ? 'w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500'
            : `w-4 h-4 shrink-0 ${ICON_TONE_CLASS[tone]}`;

          return (
            <button
              key={item.key}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              title={item.title}
              aria-label={item.ariaLabel}
              onClick={() => {
                if (item.disabled) return;
                onClose();
                item.onClick?.();
              }}
              className={rowClass}
            >
              <Icon className={iconClass} strokeWidth={1.85} />
              <span className="truncate flex-1">{item.label}</span>
              {item.badge && (
                <span className="text-[11px] font-normal text-slate-400 dark:text-slate-500 shrink-0">
                  {item.badge}
                </span>
              )}
            </button>
          );
        });

        if (idx === 0) {
          return <React.Fragment key="primary">{renderedItems}</React.Fragment>;
        }

        return (
          <div
            key={`section-${idx}`}
            className="border-t border-slate-100 dark:border-slate-800 mt-1 pt-1"
          >
            {renderedItems}
          </div>
        );
      })}
    </>
  );
}

/**
 * Standardized compact single-line row action dropdown menu.
 * Supports both portal-positioned table row menus and inline anchor-positioned menus.
 */
export function RowActionMenu<T>(props: RowActionMenuProps<T>) {
  if ('isOpen' in props && props.isOpen !== undefined) {
    if (!props.isOpen) return null;
    return (
      <div
        role="menu"
        aria-label={props.ariaLabel || 'Row actions'}
        className={`absolute right-0 top-full mt-1.5 z-30 sbu-popover-enter ${CARD_CONTAINER_CLASS} ${props.className || ''}`}
      >
        <RowActionMenuContent
          code={props.code}
          status={props.status}
          items={props.items}
          onClose={props.onClose}
        />
      </div>
    );
  }

  return (
    <RowActionMenuPortal
      menu={props.menu}
      scrollContainerRef={props.scrollContainerRef}
      onClose={props.onClose}
      fallbackWidth={224}
      className={CARD_CONTAINER_CLASS}
    >
      {(item, closeMenu) => {
        const config = props.getMenu(item);
        return (
          <RowActionMenuContent
            code={config.code}
            status={config.status}
            items={config.items}
            onClose={closeMenu}
          />
        );
      }}
    </RowActionMenuPortal>
  );
}
