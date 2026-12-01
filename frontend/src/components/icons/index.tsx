// Auto-generated from frontend/src/assets/icons/*.svg (see ICONS.md).
// Do not edit SVG paths here directly — update the source .svg files and regenerate.
import React from 'react';

export interface SbuIconProps extends Omit<React.SVGProps<SVGSVGElement>, 'strokeWidth'> {
  size?: number | string;
  /** Ignored intentionally — drawn stroke weights in ICONS.md must not be overridden. */
  strokeWidth?: number | string;
  optical?: '16' | '32';
}

export type SbuIcon = React.FC<SbuIconProps>;

const LARGE_CLASS_RE = /\b(?:w|h|size)-(?:[6-9]|1[0-6]|\[(?:2[4-9]|[3-9]\d)px\])\b/;

function shouldUse32(size?: number | string, className?: string, optical?: '16' | '32'): boolean {
  if (optical === '32') return true;
  if (optical === '16') return false;
  if (typeof size === 'number' && size >= 24) return true;
  if (typeof size === 'string' && parseFloat(size) >= 24) return true;
  return Boolean(className && LARGE_CLASS_RE.test(className));
}

function createIcon(displayName: string, body16: React.ReactNode, body32?: React.ReactNode): SbuIcon {
  const Icon: SbuIcon = ({
    size,
    strokeWidth: _ignoredStrokeWidth,
    optical,
    className,
    width,
    height,
    ...rest
  }) => {
    const use32 = Boolean(body32) && shouldUse32(size, className, optical);
    const hasAccessibleLabel = Boolean(rest['aria-label'] || rest['aria-labelledby']);
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={use32 ? '0 0 32 32' : '0 0 16 16'}
        width={width ?? size}
        height={height ?? size}
        fill="none"
        stroke="currentColor"
        strokeWidth={use32 ? 2.2 : 1.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden={hasAccessibleLabel ? undefined : true}
        className={className}
        {...rest}
      >
        {use32 ? body32 : body16}
      </svg>
    );
  };
  Icon.displayName = displayName;
  return Icon;
}

const _ic_activity = createIcon('activity', <>
<path d="M1.8 8h2.6l1.8-4.8 3.2 9.6L11.4 8h2.8" fill="none" />
</>);
const _ic_alert_circle = createIcon('alert-circle', <>
<circle cx="8" cy="8" r="6.2" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="8" cy="8" r="6.2" fill="none" />
  <path d="M8 5.1v3.4" fill="none" />
  <circle cx="8" cy="10.9" r="0.7" fill="currentColor" stroke="none" />
</>);
const _ic_alert_triangle = createIcon('alert-triangle', <>
<path d="M6.8 2.6a1.4 1.4 0 0 1 2.4 0l4.8 8.6a1.4 1.4 0 0 1-1.2 2.1H3.2a1.4 1.4 0 0 1-1.2-2.1l4.8-8.6Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M6.8 2.6a1.4 1.4 0 0 1 2.4 0l4.8 8.6a1.4 1.4 0 0 1-1.2 2.1H3.2a1.4 1.4 0 0 1-1.2-2.1l4.8-8.6Z" fill="none" />
  <path d="M8 6.2v2.9" fill="none" />
  <circle cx="8" cy="11.2" r="0.7" fill="currentColor" stroke="none" />
</>);
const _ic_arrow_down_right = createIcon('arrow-down-right', <>
<path d="M4.2 4.2 11.8 11.8M11.8 6v5.8H6" fill="none" />
</>);
const _ic_arrow_left_right = createIcon('arrow-left-right', <>
<path d="M2.5 5.2h11M10.7 2.5 13.5 5.2l-2.8 2.7M13.5 10.8h-11M5.3 8.1 2.5 10.8l2.8 2.7" fill="none" />
</>);
const _ic_arrow_right = createIcon('arrow-right', <>
<path d="M2.5 8h11M9.2 3.8 13.5 8l-4.3 4.2" fill="none" />
</>);
const _ic_arrow_up_down = createIcon('arrow-up-down', <>
<path d="M5.2 13.5v-11M2.5 5.3 5.2 2.5l2.7 2.8M10.8 2.5v11M8.1 10.7l2.7 2.8 2.7-2.8" fill="none" />
</>);
const _ic_arrow_up_right = createIcon('arrow-up-right', <>
<path d="M4.2 11.8 11.8 4.2M6 4.2h5.8V10" fill="none" />
</>);
const _ic_ban = createIcon('ban', <>
<circle cx="8" cy="8" r="6.2" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="8" cy="8" r="6.2" fill="none" />
  <path d="m3.7 3.7 8.6 8.6" fill="none" />
</>);
const _ic_banknote = createIcon('banknote', <>
<rect x="1.8" y="3.8" width="12.4" height="8.4" rx="1.6" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <rect x="1.8" y="3.8" width="12.4" height="8.4" rx="1.6" fill="none" />
  <circle cx="8" cy="8" r="1.9" fill="none" />
  <path d="M4.2 8h.1M11.7 8h.1" fill="none" />
</>);
const _ic_bell = createIcon('bell', <>
<path d="M12.2 6.8a4.2 4.2 0 1 0-8.4 0c0 3-1.3 4.2-1.6 4.7h11.6c-.3-.5-1.6-1.7-1.6-4.7Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M12.2 6.8a4.2 4.2 0 1 0-8.4 0c0 3-1.3 4.2-1.6 4.7h11.6c-.3-.5-1.6-1.7-1.6-4.7ZM6.4 13.5a1.8 1.8 0 0 0 3.2 0" fill="none" />
</>);
const _ic_book_open = createIcon('book-open', <>
<path d="M8 4a2.8 2.8 0 0 0-2.8-1.4H2.2v9.6h3A2.8 2.8 0 0 1 8 13.6a2.8 2.8 0 0 1 2.8-1.4h3V2.6h-3A2.8 2.8 0 0 0 8 4Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M8 4a2.8 2.8 0 0 0-2.8-1.4H2.2v9.6h3A2.8 2.8 0 0 1 8 13.6a2.8 2.8 0 0 1 2.8-1.4h3V2.6h-3A2.8 2.8 0 0 0 8 4ZM8 4v9.6" fill="none" />
</>);
const _ic_briefcase = createIcon('briefcase', <>
<rect x="2" y="4.8" width="12" height="8.8" rx="1.8" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <rect x="2" y="4.8" width="12" height="8.8" rx="1.8" fill="none" />
  <path d="M5.6 4.8V3.4a1.2 1.2 0 0 1 1.2-1.2h2.4a1.2 1.2 0 0 1 1.2 1.2v1.4M2 8.6h12" fill="none" />
</>);
const _ic_building = createIcon('building', <>
<rect x="3.2" y="2.2" width="9.6" height="12" rx="1.2" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <rect x="3.2" y="2.2" width="9.6" height="12" rx="1.2" fill="none" />
  <path d="M1.8 14.2h12.4M6.4 14.2v-2.6h3.2v2.6M6 5.2h.2M9.8 5.2h.2M6 8h.2M9.8 8h.2" fill="none" />
</>);
const _ic_calculator = createIcon('calculator', <>
<rect x="3" y="1.8" width="10" height="12.4" rx="1.8" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <rect x="3" y="1.8" width="10" height="12.4" rx="1.8" fill="none" />
  <rect x="5.2" y="3.8" width="5.6" height="2.2" rx="0.5" fill="none" />
  <circle cx="5.6" cy="8.7" r="0.65" fill="currentColor" stroke="none" />
  <circle cx="8" cy="8.7" r="0.65" fill="currentColor" stroke="none" />
  <circle cx="10.4" cy="8.7" r="0.65" fill="currentColor" stroke="none" />
  <circle cx="5.6" cy="11.3" r="0.65" fill="currentColor" stroke="none" />
  <circle cx="8" cy="11.3" r="0.65" fill="currentColor" stroke="none" />
  <circle cx="10.4" cy="11.3" r="0.65" fill="currentColor" stroke="none" />
</>);
const _ic_calendar = createIcon(
  'calendar',
  <>
<path d="M2 6.8h12v5.2a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6.8Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <rect x="2" y="3.2" width="12" height="10.8" rx="2" fill="none" />
  <path d="M5.2 1.7v2.4M10.8 1.7v2.4M2 6.8h12" fill="none" />
  <circle cx="5.5" cy="9.8" r="0.7" fill="currentColor" stroke="none" />
  <circle cx="8" cy="9.8" r="0.7" fill="currentColor" stroke="none" />
  <circle cx="10.5" cy="9.8" r="0.7" fill="currentColor" stroke="none" />
  </>,
  <>
<path d="M4 13.4h24V24a3.5 3.5 0 0 1-3.5 3.5h-17A3.5 3.5 0 0 1 4 24V13.4Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <rect x="4" y="6.2" width="24" height="21.3" rx="3.5" fill="none" />
  <path d="M10.4 3.4v4.8M21.6 3.4v4.8M4 13.4h24" fill="none" />
  <circle cx="10.5" cy="18.2" r="1.1" fill="currentColor" stroke="none" />
  <circle cx="16" cy="18.2" r="1.1" fill="currentColor" stroke="none" />
  <circle cx="21.5" cy="18.2" r="1.1" fill="currentColor" stroke="none" />
  <circle cx="10.5" cy="22.8" r="1.1" fill="currentColor" stroke="none" />
  <circle cx="16" cy="22.8" r="1.1" fill="currentColor" stroke="none" />
  </>
);
const _ic_calendar_check = createIcon('calendar-check', <>
<path d="M2 6.8h12v5.2a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6.8Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <rect x="2" y="3.2" width="12" height="10.8" rx="2" fill="none" />
  <path d="M5.2 1.7v2.4M10.8 1.7v2.4M2 6.8h12M6 10.4l1.4 1.4 2.8-2.9" fill="none" />
</>);
const _ic_calendar_clock = createIcon('calendar-clock', <>
<path d="M2 6.8h11v2.2a3.2 3.2 0 0 0-4.2 5H4a2 2 0 0 1-2-2V6.8Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M8.5 14H4a2 2 0 0 1-2-2V5.2a2 2 0 0 1 2-2h7.6a2 2 0 0 1 2 2v2.4M5 1.7v2.4M10.4 1.7v2.4M2 6.8h11.6" fill="none" />
  <circle cx="11.6" cy="11.6" r="2.7" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="11.6" cy="11.6" r="2.7" fill="none" />
  <path d="M11.6 10.3v1.4l.9.6" fill="none" />
</>);
const _ic_calendar_range = createIcon('calendar-range', <>
<path d="M2 6.8h12v5.2a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6.8Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <rect x="2" y="3.2" width="12" height="10.8" rx="2" fill="none" />
  <path d="M5.2 1.7v2.4M10.8 1.7v2.4M2 6.8h12M5 9.8h6M5 9.8v1.6M11 9.8v1.6" fill="none" />
</>);
const _ic_camera = createIcon('camera', <>
<path d="M2 5.4a1.6 1.6 0 0 1 1.6-1.6h1.5l1-1.4h3.8l1 1.4h1.5A1.6 1.6 0 0 1 14 5.4v6.4a1.6 1.6 0 0 1-1.6 1.6H3.6A1.6 1.6 0 0 1 2 11.8V5.4Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M2 5.4a1.6 1.6 0 0 1 1.6-1.6h1.5l1-1.4h3.8l1 1.4h1.5A1.6 1.6 0 0 1 14 5.4v6.4a1.6 1.6 0 0 1-1.6 1.6H3.6A1.6 1.6 0 0 1 2 11.8V5.4Z" fill="none" />
  <circle cx="8" cy="8.5" r="2.2" fill="none" />
</>);
const _ic_check = createIcon('check', <>
<path d="m2.8 8.3 3.4 3.4 7-7.4" fill="none" />
</>);
const _ic_check_circle = createIcon(
  'check-circle',
  <>
<circle cx="8" cy="8" r="6.2" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="8" cy="8" r="6.2" fill="none" />
  <path d="m5.5 8.2 1.7 1.7 3.4-3.6" fill="none" />
  </>,
  <>
<circle cx="16" cy="16" r="12.4" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="16" cy="16" r="12.4" fill="none" />
  <path d="m11 16.4 3.4 3.4 6.8-7.2" fill="none" />
  </>
);
const _ic_chevron_down = createIcon('chevron-down', <>
<path d="m4.2 6.2 3.8 3.8 3.8-3.8" fill="none" />
</>);
const _ic_chevron_left = createIcon('chevron-left', <>
<path d="m9.8 4.2-3.8 3.8 3.8 3.8" fill="none" />
</>);
const _ic_chevron_right = createIcon('chevron-right', <>
<path d="m6.2 4.2 3.8 3.8-3.8 3.8" fill="none" />
</>);
const _ic_chevron_up = createIcon('chevron-up', <>
<path d="m4.2 9.8 3.8-3.8 3.8 3.8" fill="none" />
</>);
const _ic_chevrons_down_up = createIcon('chevrons-down-up', <>
<path d="m4.8 3.2 3.2 3 3.2-3M4.8 12.8l3.2-3 3.2 3" fill="none" />
</>);
const _ic_chevrons_left = createIcon('chevrons-left', <>
<path d="m7.8 4.4-3.6 3.6 3.6 3.6M11.8 4.4 8.2 8l3.6 3.6" fill="none" />
</>);
const _ic_chevrons_right = createIcon('chevrons-right', <>
<path d="M4.2 4.4 7.8 8l-3.6 3.6M8.2 4.4 11.8 8l-3.6 3.6" fill="none" />
</>);
const _ic_chevrons_up_down = createIcon('chevrons-up-down', <>
<path d="m4.8 6.2 3.2-3 3.2 3M4.8 9.8l3.2 3 3.2-3" fill="none" />
</>);
const _ic_clipboard_check = createIcon('clipboard-check', <>
<rect x="3" y="2.8" width="10" height="11.5" rx="1.6" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M5.5 2.8h-.9A1.6 1.6 0 0 0 3 4.4v8.3a1.6 1.6 0 0 0 1.6 1.6h6.8a1.6 1.6 0 0 0 1.6-1.6V4.4a1.6 1.6 0 0 0-1.6-1.6h-.9" fill="none" />
  <rect x="5.5" y="1.6" width="5" height="2.4" rx="0.8" fill="none" />
  <path d="m5.8 9.1 1.5 1.5 3-3.1" fill="none" />
</>);
const _ic_clipboard_list = createIcon(
  'clipboard-list',
  <>
<rect x="3" y="2.8" width="10" height="11.5" rx="1.6" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M5.5 2.8h-.9A1.6 1.6 0 0 0 3 4.4v8.3a1.6 1.6 0 0 0 1.6 1.6h6.8a1.6 1.6 0 0 0 1.6-1.6V4.4a1.6 1.6 0 0 0-1.6-1.6h-.9" fill="none" />
  <rect x="5.5" y="1.6" width="5" height="2.4" rx="0.8" fill="none" />
  <path d="M7.3 7.4h3.3M7.3 10.4h3.3" fill="none" />
  <circle cx="5.4" cy="7.4" r="0.65" fill="currentColor" stroke="none" />
  <circle cx="5.4" cy="10.4" r="0.65" fill="currentColor" stroke="none" />
  </>,
  <>
<rect x="6" y="5.6" width="20" height="23" rx="3" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M11 5.6H9a3 3 0 0 0-3 3v17a3 3 0 0 0 3 3h14a3 3 0 0 0 3-3v-17a3 3 0 0 0-3-3h-2" fill="none" />
  <rect x="11" y="3.2" width="10" height="4.6" rx="1.5" fill="none" />
  <path d="M14.4 13.8h6.8M14.4 18.4h6.8M14.4 23h4.6" fill="none" />
  <circle cx="10.8" cy="13.8" r="1.1" fill="currentColor" stroke="none" />
  <circle cx="10.8" cy="18.4" r="1.1" fill="currentColor" stroke="none" />
  <circle cx="10.8" cy="23" r="1.1" fill="currentColor" stroke="none" />
  </>
);
const _ic_clock = createIcon('clock', <>
<circle cx="8" cy="8" r="6.2" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="8" cy="8" r="6.2" fill="none" />
  <path d="M8 4.6v3.6l2.4 1.4" fill="none" />
</>);
const _ic_close = createIcon('close', <>
<path d="m3.8 3.8 8.4 8.4M12.2 3.8l-8.4 8.4" fill="none" />
</>);
const _ic_cloud_upload = createIcon(
  'cloud-upload',
  <>
<path d="M4.5 11.4H3.8a2.4 2.4 0 0 1-.4-4.7A4.2 4.2 0 0 1 11.5 6a2.6 2.6 0 0 1 .7 5.1h-.7" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M4.5 11.4H3.8a2.4 2.4 0 0 1-.4-4.7A4.2 4.2 0 0 1 11.5 6a2.6 2.6 0 0 1 .7 5.1h-.7M8 14V8.4M5.8 10.4 8 8.2l2.2 2.2" fill="none" />
  </>,
  <>
<path d="M9.2 22.8H7.6a4.8 4.8 0 0 1-.8-9.4A8.4 8.4 0 0 1 23 12a5.2 5.2 0 0 1 1.4 10.2h-1.6" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M9.2 22.8H7.6a4.8 4.8 0 0 1-.8-9.4A8.4 8.4 0 0 1 23 12a5.2 5.2 0 0 1 1.4 10.2h-1.6M16 28V16.8M11.6 20.8 16 16.4l4.4 4.4" fill="none" />
  </>
);
const _ic_compass = createIcon(
  'compass',
  <>
<circle cx="8" cy="8" r="6.2" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="8" cy="8" r="6.2" fill="none" />
  <path d="m10.6 5.4-1.4 3.8-3.8 1.4 1.4-3.8 3.8-1.4Z" fill="none" />
  </>,
  <>
<circle cx="16" cy="16" r="12.4" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="16" cy="16" r="12.4" fill="none" />
  <path d="m21.4 10.6-3 7.8-7.8 3 3-7.8 7.8-3Z" fill="none" />
  <circle cx="16" cy="16" r="1.1" fill="currentColor" stroke="none" />
  </>
);
const _ic_copy = createIcon('copy', <>
<rect x="5.4" y="5.4" width="8.4" height="8.4" rx="1.6" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <rect x="5.4" y="5.4" width="8.4" height="8.4" rx="1.6" fill="none" />
  <path d="M3.6 10.6h-.4A1.4 1.4 0 0 1 1.8 9.2V3.6a1.4 1.4 0 0 1 1.4-1.4h5.6a1.4 1.4 0 0 1 1.4 1.4v.4" fill="none" />
</>);
const _ic_copy_plus = createIcon('copy-plus', <>
<rect x="5.4" y="5.4" width="8.4" height="8.4" rx="1.6" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <rect x="5.4" y="5.4" width="8.4" height="8.4" rx="1.6" fill="none" />
  <path d="M3.6 10.6h-.4A1.4 1.4 0 0 1 1.8 9.2V3.6a1.4 1.4 0 0 1 1.4-1.4h5.6a1.4 1.4 0 0 1 1.4 1.4v.4M9.6 7.8v3.6M7.8 9.6h3.6" fill="none" />
</>);
const _ic_cpu = createIcon('cpu', <>
<rect x="4.2" y="4.2" width="7.6" height="7.6" rx="1.4" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <rect x="4.2" y="4.2" width="7.6" height="7.6" rx="1.4" fill="none" />
  <rect x="6.5" y="6.5" width="3" height="3" rx="0.4" fill="none" />
  <path d="M6.2 2v2.2M9.8 2v2.2M6.2 11.8V14M9.8 11.8V14M2 6.2h2.2M2 9.8h2.2M11.8 6.2H14M11.8 9.8H14" fill="none" />
</>);
const _ic_credit_card = createIcon('credit-card', <>
<rect x="1.8" y="3.4" width="12.4" height="9.2" rx="1.8" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <rect x="1.8" y="3.4" width="12.4" height="9.2" rx="1.8" fill="none" />
  <path d="M1.8 6.8h12.4M4.4 9.8h2.8" fill="none" />
</>);
const _ic_document_check = createIcon('document-check', <>
<path d="M4 1.7h5.2L12.5 5v9.3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V2.7a1 1 0 0 1 1-1Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M4 1.7h5.2L12.5 5v9.3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V2.7a1 1 0 0 1 1-1Z" fill="none" />
  <path d="M9.2 1.7V5h3.3" fill="none" />
  <path d="m5.6 9.8 1.5 1.5 3.2-3.3" fill="none" />
</>);
const _ic_document_sheet = createIcon('document-sheet', <>
<path d="M4 1.7h5.2L12.5 5v9.3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V2.7a1 1 0 0 1 1-1Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M4 1.7h5.2L12.5 5v9.3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V2.7a1 1 0 0 1 1-1Z" fill="none" />
  <path d="M9.2 1.7V5h3.3" fill="none" />
  <path d="M5.2 8h5.6M5.2 10.8h5.6M7.8 8v4.6" fill="none" />
</>);
const _ic_document_text = createIcon('document-text', <>
<path d="M4 1.7h5.2L12.5 5v9.3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V2.7a1 1 0 0 1 1-1Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M4 1.7h5.2L12.5 5v9.3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V2.7a1 1 0 0 1 1-1Z" fill="none" />
  <path d="M9.2 1.7V5h3.3" fill="none" />
  <path d="M5.4 8.2h5.2M5.4 10.8h3.6" fill="none" />
</>);
const _ic_download = createIcon('download', <>
<path d="M2.2 10.4h11.6v1.8a1.6 1.6 0 0 1-1.6 1.6H3.8a1.6 1.6 0 0 1-1.6-1.6v-1.8Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M8 2.2v7.6M5.2 7.2 8 10l2.8-2.8M2.2 10.4v1.8a1.6 1.6 0 0 0 1.6 1.6h8.4a1.6 1.6 0 0 0 1.6-1.6v-1.8" fill="none" />
</>);
const _ic_external_link = createIcon('external-link', <>
<rect x="2.2" y="4.2" width="9.6" height="9.6" rx="1.8" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M7.5 4.2H4a1.8 1.8 0 0 0-1.8 1.8v6A1.8 1.8 0 0 0 4 13.8h6a1.8 1.8 0 0 0 1.8-1.8V8.5" fill="none" />
  <path d="M9.6 2.2h4.2v4.2M7.6 8.4l6.2-6.2" fill="none" />
</>);
const _ic_eye = createIcon('eye', <>
<path d="M1.8 8s2.4-4.2 6.2-4.2S14.2 8 14.2 8s-2.4 4.2-6.2 4.2S1.8 8 1.8 8Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M1.8 8s2.4-4.2 6.2-4.2S14.2 8 14.2 8s-2.4 4.2-6.2 4.2S1.8 8 1.8 8Z" fill="none" />
  <circle cx="8" cy="8" r="1.8" fill="none" />
</>);
const _ic_eye_off = createIcon('eye-off', <>
<path d="M1.8 8s2.4-4.2 6.2-4.2S14.2 8 14.2 8s-2.4 4.2-6.2 4.2S1.8 8 1.8 8Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M6.7 3.9A6.6 6.6 0 0 1 8 3.8c3.8 0 6.2 4.2 6.2 4.2a11 11 0 0 1-1.9 2.3M9.8 11.9A6.4 6.4 0 0 1 8 12.2C4.2 12.2 1.8 8 1.8 8a11 11 0 0 1 2.4-2.8M2.2 2.2l11.6 11.6" fill="none" />
</>);
const _ic_filter = createIcon('filter', <>
<path d="M2.2 2.8h11.6l-4.4 5.2v4.3l-2.8 1.5V8L2.2 2.8Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M2.2 2.8h11.6l-4.4 5.2v4.3l-2.8 1.5V8L2.2 2.8Z" fill="none" />
</>);
const _ic_flame = createIcon('flame', <>
<path d="M8.4 1.8c.5 2.4 3.6 3.7 3.6 7a4 4 0 0 1-8 0c0-1.9 1-3.3 2-4.4.1 1 .8 1.6 1.5 1.7-.4-1.5.1-3.1.9-4.3Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M8.4 1.8c.5 2.4 3.6 3.7 3.6 7a4 4 0 0 1-8 0c0-1.9 1-3.3 2-4.4.1 1 .8 1.6 1.5 1.7-.4-1.5.1-3.1.9-4.3Z" fill="none" />
</>);
const _ic_folder_kanban = createIcon('folder-kanban', <>
<path d="M2.2 4a1.4 1.4 0 0 1 1.4-1.4h2.8l1.4 1.8h4.6a1.4 1.4 0 0 1 1.4 1.4v6.6a1.4 1.4 0 0 1-1.4 1.4H3.6a1.4 1.4 0 0 1-1.4-1.4V4Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M2.2 4a1.4 1.4 0 0 1 1.4-1.4h2.8l1.4 1.8h4.6a1.4 1.4 0 0 1 1.4 1.4v6.6a1.4 1.4 0 0 1-1.4 1.4H3.6a1.4 1.4 0 0 1-1.4-1.4V4Z" fill="none" />
  <path d="M5.4 7.4v4M8 7.4v2.4M10.6 7.4v3.4" fill="none" />
</>);
const _ic_folder_open = createIcon('folder-open', <>
<path d="M2.2 6.8h11.6l-1.3 6.2a1.4 1.4 0 0 1-1.4 1H3.5a1.4 1.4 0 0 1-1.3-1.4V6.8Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M2.2 12.6V4a1.4 1.4 0 0 1 1.4-1.4h2.8l1.4 1.8h4.2a1.4 1.4 0 0 1 1.4 1.4v1M2.2 12.6l1.3-5.8h10.3l-1.3 5.8a1.4 1.4 0 0 1-1.4 1H3.6a1.4 1.4 0 0 1-1.4-1Z" fill="none" />
</>);
const _ic_git_compare = createIcon('git-compare', <>
<circle cx="4.2" cy="4.2" r="1.8" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="11.8" cy="11.8" r="1.8" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="4.2" cy="4.2" r="1.8" fill="none" />
  <circle cx="11.8" cy="11.8" r="1.8" fill="none" />
  <path d="M4.2 6v4.4a1.6 1.6 0 0 0 1.6 1.4h1.4M11.8 10V5.6a1.6 1.6 0 0 0-1.6-1.4H8.8M9.8 2.8 8.4 4.2l1.4 1.4M6.2 10.4l1.4 1.4-1.4 1.4" fill="none" />
</>);
const _ic_hard_hat = createIcon('hard-hat', <>
<path d="M3 10.6a5 5 0 0 1 10 0H3Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M3 10.6a5 5 0 0 1 10 0M1.8 10.6h12.4v1.8a1 1 0 0 1-1 1H2.8a1 1 0 0 1-1-1v-1.8ZM6.6 5.8V3.6a1.4 1.4 0 0 1 2.8 0v2.2" fill="none" />
</>);
const _ic_hash = createIcon('hash', <>
<path d="M2.6 5.8h10.8M2.6 10.2h10.8M6.4 2.4 5 13.6M11 2.4 9.6 13.6" fill="none" />
</>);
const _ic_help_circle = createIcon('help-circle', <>
<circle cx="8" cy="8" r="6.2" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="8" cy="8" r="6.2" fill="none" />
  <path d="M6.3 6.2a1.8 1.8 0 0 1 3.4.7c0 1.1-1.7 1.3-1.7 2.2" fill="none" />
  <circle cx="8" cy="11.2" r="0.7" fill="currentColor" stroke="none" />
</>);
const _ic_history = createIcon('history', <>
<circle cx="8.2" cy="8" r="5.6" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M2.4 4.2v3h3" fill="none" />
  <path d="M2.6 7.2a5.6 5.6 0 1 1 .7 3.8M8.2 5v3.2l2.1 1.2" fill="none" />
</>);
const _ic_info = createIcon('info', <>
<circle cx="8" cy="8" r="6.2" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="8" cy="8" r="6.2" fill="none" />
  <path d="M8 7.6v3.3" fill="none" />
  <circle cx="8" cy="5.3" r="0.7" fill="currentColor" stroke="none" />
</>);
const _ic_key = createIcon('key', <>
<circle cx="5.4" cy="10.4" r="3.2" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="5.4" cy="10.4" r="3.2" fill="none" />
  <path d="m7.8 8 6-6M11.6 4.2l1.8 1.8M9.8 6l1.5 1.5" fill="none" />
</>);
const _ic_landmark = createIcon('landmark', <>
<path d="M8 2.2 2.4 5.4h11.2L8 2.2Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M8 2.2 2.4 5.4h11.2L8 2.2ZM3.8 5.4v6.4M6.6 5.4v6.4M9.4 5.4v6.4M12.2 5.4v6.4M2 13.6h12" fill="none" />
</>);
const _ic_layers = createIcon('layers', <>
<path d="m8 2.2 5.8 3.2L8 8.6 2.2 5.4 8 2.2Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="m8 2.2 5.8 3.2L8 8.6 2.2 5.4 8 2.2ZM2.2 8.2 8 11.4l5.8-3.2M2.2 10.8 8 14l5.8-3.2" fill="none" />
</>);
const _ic_layout_dashboard = createIcon('layout-dashboard', <>
<rect x="2.2" y="2.2" width="4.8" height="6.2" rx="1.2" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <rect x="9" y="2.2" width="4.8" height="3.8" rx="1.2" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <rect x="9" y="8" width="4.8" height="5.8" rx="1.2" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <rect x="2.2" y="10.4" width="4.8" height="3.4" rx="1.2" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <rect x="2.2" y="2.2" width="4.8" height="6.2" rx="1.2" fill="none" />
  <rect x="9" y="2.2" width="4.8" height="3.8" rx="1.2" fill="none" />
  <rect x="9" y="8" width="4.8" height="5.8" rx="1.2" fill="none" />
  <rect x="2.2" y="10.4" width="4.8" height="3.4" rx="1.2" fill="none" />
</>);
const _ic_link = createIcon('link', <>
<path d="M6.6 5.2H4.8a2.8 2.8 0 0 0 0 5.6h1.8M9.4 5.2h1.8a2.8 2.8 0 0 1 0 5.6H9.4M5.6 8h4.8" fill="none" />
</>);
const _ic_list_checks = createIcon('list-checks', <>
<path d="m2.2 4.6 1.3 1.3 2.5-2.5M8.2 4.8h5.6M2.2 9.4l1.3 1.3 2.5-2.5M8.2 9.6h5.6M8.2 13h5.6" fill="none" />
</>);
const _ic_loader = createIcon(
  'loader',
  <>
<circle cx="8" cy="8" r="5.8" strokeOpacity="0.22" fill="none" />
  <path d="M8 2.2a5.8 5.8 0 0 1 5.8 5.8" fill="none" />
  </>,
  <>
<circle cx="16" cy="16" r="11.6" strokeOpacity="0.22" fill="none" />
  <path d="M16 4.4A11.6 11.6 0 0 1 27.6 16" fill="none" />
  </>
);
const _ic_lock = createIcon('lock', <>
<rect x="2.8" y="7" width="10.4" height="7.1" rx="1.8" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <rect x="2.8" y="7" width="10.4" height="7.1" rx="1.8" fill="none" />
  <path d="M5.2 7V5a2.8 2.8 0 0 1 5.6 0v2" fill="none" />
  <circle cx="8" cy="10.5" r="0.85" fill="currentColor" stroke="none" />
</>);
const _ic_log_out = createIcon('log-out', <>
<path d="M6.2 2.2H3.8a1.6 1.6 0 0 0-1.6 1.6v8.4a1.6 1.6 0 0 0 1.6 1.6h2.4" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M6.2 2.2H3.8a1.6 1.6 0 0 0-1.6 1.6v8.4a1.6 1.6 0 0 0 1.6 1.6h2.4M10.8 5.2 13.6 8l-2.8 2.8M6.2 8h7.4" fill="none" />
</>);
const _ic_map_pin = createIcon('map-pin', <>
<path d="M8 14.3c3-2.6 4.7-5 4.7-7.7a4.7 4.7 0 1 0-9.4 0c0 2.7 1.7 5.1 4.7 7.7Zm0-5.95a1.75 1.75 0 1 1 0-3.5 1.75 1.75 0 0 1 0 3.5Z" fill="currentColor" fillOpacity="0.22" stroke="none" fillRule="evenodd" />
  <path d="M8 14.3c3-2.6 4.7-5 4.7-7.7a4.7 4.7 0 1 0-9.4 0c0 2.7 1.7 5.1 4.7 7.7Z" fill="none" />
  <circle cx="8" cy="6.6" r="1.75" fill="none" />
</>);
const _ic_maximize = createIcon('maximize', <>
<path d="M9.6 2.2h4.2v4.2M6.4 13.8H2.2V9.6M13.8 2.2 9.4 6.6M2.2 13.8l4.4-4.4" fill="none" />
</>);
const _ic_menu = createIcon('menu', <>
<path d="M2.4 4.2h11.2M2.4 8h11.2M2.4 11.8h11.2" fill="none" />
</>);
const _ic_message_square = createIcon('message-square', <>
<path d="M2.2 4a1.8 1.8 0 0 1 1.8-1.8h8A1.8 1.8 0 0 1 13.8 4v6a1.8 1.8 0 0 1-1.8 1.8H6L2.2 14V4Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M2.2 4a1.8 1.8 0 0 1 1.8-1.8h8A1.8 1.8 0 0 1 13.8 4v6a1.8 1.8 0 0 1-1.8 1.8H6L2.2 14V4Z" fill="none" />
</>);
const _ic_minimize = createIcon('minimize', <>
<path d="M2.2 9.6h4.2v4.2M13.8 6.4H9.6V2.2M9.6 6.4l4.2-4.2M6.4 9.6l-4.2 4.2" fill="none" />
</>);
const _ic_minus = createIcon('minus', <>
<path d="M2.8 8h10.4" fill="none" />
</>);
const _ic_moon = createIcon('moon', <>
<path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8a5.8 5.8 0 1 0 6.8 6.8Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8a5.8 5.8 0 1 0 6.8 6.8Z" />
</>);
const _ic_more_vertical = createIcon('more-vertical', <>
<circle cx="8" cy="3.6" r="1.15" fill="currentColor" stroke="none" />
  <circle cx="8" cy="8" r="1.15" fill="currentColor" stroke="none" />
  <circle cx="8" cy="12.4" r="1.15" fill="currentColor" stroke="none" />
</>);
const _ic_package = createIcon('package', <>
<path d="m8 2 5.4 3v6L8 14l-5.4-3V5L8 2Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="m8 2 5.4 3v6L8 14l-5.4-3V5L8 2ZM2.6 5 8 8l5.4-3M8 8v6" fill="none" />
</>);
const _ic_pen_nib = createIcon('pen-nib', <>
<path d="M8 2.2 12.8 7l-1.9 4.8H5.1L3.2 7 8 2.2Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M8 2.2 12.8 7l-1.9 4.8H5.1L3.2 7 8 2.2ZM8 2.2v4.6M4.2 14h7.6" fill="none" />
  <circle cx="8" cy="7.8" r="1" fill="currentColor" stroke="none" />
</>);
const _ic_pencil = createIcon('pencil', <>
<path d="M11.1 2.2a1.6 1.6 0 0 1 2.3 2.3L5.6 12.3l-3.2.9.9-3.2 7.8-7.8Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M11.1 2.2a1.6 1.6 0 0 1 2.3 2.3L5.6 12.3l-3.2.9.9-3.2 7.8-7.8Z" fill="none" />
  <path d="m9.6 3.7 2.3 2.3" fill="none" />
</>);
const _ic_peso = createIcon('peso', <>
<circle cx="8" cy="8" r="6.2" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="8" cy="8" r="6.2" fill="none" />
  <path d="M6.1 11.4V4.8h2.4a1.8 1.8 0 0 1 0 3.6H6.1M5 6.4h5.6M5 8h4.8" fill="none" />
</>);
const _ic_phone = createIcon('phone', <>
<path d="M3.6 2.2h2.5l1.1 2.9-1.5 1.2a8 8 0 0 0 4 4l1.2-1.5 2.9 1.1v2.5a1.4 1.4 0 0 1-1.5 1.4A10.6 10.6 0 0 1 2.2 3.7 1.4 1.4 0 0 1 3.6 2.2Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M3.6 2.2h2.5l1.1 2.9-1.5 1.2a8 8 0 0 0 4 4l1.2-1.5 2.9 1.1v2.5a1.4 1.4 0 0 1-1.5 1.4A10.6 10.6 0 0 1 2.2 3.7 1.4 1.4 0 0 1 3.6 2.2Z" fill="none" />
</>);
const _ic_play_circle = createIcon('play-circle', <>
<circle cx="8" cy="8" r="6.2" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="8" cy="8" r="6.2" fill="none" />
  <path d="m6.7 5.7 3.7 2.3-3.7 2.3V5.7Z" fill="currentColor" stroke="none" />
</>);
const _ic_plus = createIcon('plus', <>
<path d="M8 2.8v10.4M2.8 8h10.4" fill="none" />
</>);
const _ic_printer = createIcon('printer', <>
<rect x="2.2" y="6" width="11.6" height="5.2" rx="1.4" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M4.6 6V2.8a.8.8 0 0 1 .8-.8h5.2a.8.8 0 0 1 .8.8V6M4.6 11.2H3.6a1.4 1.4 0 0 1-1.4-1.4V7.4A1.4 1.4 0 0 1 3.6 6h8.8a1.4 1.4 0 0 1 1.4 1.4v2.4a1.4 1.4 0 0 1-1.4 1.4h-1" fill="none" />
  <rect x="4.6" y="9.4" width="6.8" height="4.4" rx="0.8" fill="none" />
</>);
const _ic_radio = createIcon('radio', <>
<circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none" />
  <path d="M5.4 5.4a3.7 3.7 0 0 0 0 5.2M10.6 5.4a3.7 3.7 0 0 1 0 5.2M3.3 3.3a6.6 6.6 0 0 0 0 9.4M12.7 3.3a6.6 6.6 0 0 1 0 9.4" fill="none" />
</>);
const _ic_receipt = createIcon('receipt', <>
<path d="M3.4 2.2h9.2v11.6l-1.5-1.1-1.6 1.1-1.5-1.1-1.5 1.1-1.6-1.1-1.5 1.1V2.2Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M3.4 2.2h9.2v11.6l-1.5-1.1-1.6 1.1-1.5-1.1-1.5 1.1-1.6-1.1-1.5 1.1V2.2ZM5.6 5.6h4.8M5.6 8.4h3.2" fill="none" />
</>);
const _ic_refresh = createIcon('refresh', <>
<path d="M13.5 3.4v3.2h-3.2M2.5 12.6V9.4h3.2" fill="none" />
  <path d="M3.1 6.4a5.2 5.2 0 0 1 8.8-2l1.6 2.2M12.9 9.6a5.2 5.2 0 0 1-8.8 2L2.5 9.4" fill="none" />
</>);
const _ic_repeat = createIcon('repeat', <>
<path d="m11.2 2.4 2.3 2.2-2.3 2.2M2.5 7.4V6.2a1.6 1.6 0 0 1 1.6-1.6h9.4" fill="none" />
  <path d="M4.8 13.6 2.5 11.4l2.3-2.2M13.5 8.6v1.2a1.6 1.6 0 0 1-1.6 1.6H2.5" fill="none" />
</>);
const _ic_rotate_ccw = createIcon('rotate-ccw', <>
<path d="M2.5 3.4v3.4h3.4" fill="none" />
  <path d="M3.1 6.8a5.4 5.4 0 1 1-.3 3.2" fill="none" />
</>);
const _ic_route = createIcon('route', <>
<circle cx="4" cy="12" r="1.8" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="12" cy="4" r="1.8" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="4" cy="12" r="1.8" fill="none" />
  <circle cx="12" cy="4" r="1.8" fill="none" />
  <path d="M5.8 12h3.4a2 2 0 0 0 0-4H6.8a2 2 0 0 1 0-4h3.4" fill="none" />
</>);
const _ic_save = createIcon('save', <>
<path d="M3.8 2.2h6.8l3.2 3.2v6.8a1.6 1.6 0 0 1-1.6 1.6H3.8a1.6 1.6 0 0 1-1.6-1.6V3.8a1.6 1.6 0 0 1 1.6-1.6Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M3.8 2.2h6.8l3.2 3.2v6.8a1.6 1.6 0 0 1-1.6 1.6H3.8a1.6 1.6 0 0 1-1.6-1.6V3.8a1.6 1.6 0 0 1 1.6-1.6Z" fill="none" />
  <path d="M5.2 2.2v3.4h5V2.2M5 13.8V9.4h6v4.4" fill="none" />
</>);
const _ic_search = createIcon('search', <>
<circle cx="7.1" cy="7.1" r="4.6" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="7.1" cy="7.1" r="4.6" fill="none" />
  <path d="m10.5 10.5 3.6 3.6" fill="none" />
</>);
const _ic_send = createIcon('send', <>
<path d="M13.8 2.2 2.2 6.8l4.5 2.5 2.5 4.5 4.6-11.6Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M13.8 2.2 2.2 6.8l4.5 2.5 2.5 4.5 4.6-11.6ZM13.8 2.2 6.7 9.3" fill="none" />
</>);
const _ic_settings = createIcon('settings', <>
<path d="M8 3.1a4.9 4.9 0 1 0 0 9.8 4.9 4.9 0 0 0 0-9.8Zm0 2.9a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z" fill="currentColor" fillOpacity="0.22" stroke="none" fillRule="evenodd" />
  <circle cx="8" cy="8" r="2" fill="none" />
  <path d="M8 1.8v1.4M8 12.8v1.4M1.8 8h1.4M12.8 8h1.4M3.6 3.6l1 1M11.4 11.4l1 1M12.4 3.6l-1 1M4.6 11.4l-1 1" fill="none" />
  <circle cx="8" cy="8" r="4.6" fill="none" />
</>);
const _ic_shield = createIcon('shield', <>
<path d="M8 1.7 13.3 3.7v4c0 3.3-2.2 5.4-5.3 6.6-3.1-1.2-5.3-3.3-5.3-6.6v-4L8 1.7Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M8 1.7 13.3 3.7v4c0 3.3-2.2 5.4-5.3 6.6-3.1-1.2-5.3-3.3-5.3-6.6v-4L8 1.7Z" fill="none" />
</>);
const _ic_shield_alert = createIcon('shield-alert', <>
<path d="M8 1.7 13.3 3.7v4c0 3.3-2.2 5.4-5.3 6.6-3.1-1.2-5.3-3.3-5.3-6.6v-4L8 1.7Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M8 1.7 13.3 3.7v4c0 3.3-2.2 5.4-5.3 6.6-3.1-1.2-5.3-3.3-5.3-6.6v-4L8 1.7Z" fill="none" />
  <path d="M8 5.2v3.1" fill="none" />
  <circle cx="8" cy="10.6" r="0.7" fill="currentColor" stroke="none" />
</>);
const _ic_shield_check = createIcon('shield-check', <>
<path d="M8 1.7 13.3 3.7v4c0 3.3-2.2 5.4-5.3 6.6-3.1-1.2-5.3-3.3-5.3-6.6v-4L8 1.7Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M8 1.7 13.3 3.7v4c0 3.3-2.2 5.4-5.3 6.6-3.1-1.2-5.3-3.3-5.3-6.6v-4L8 1.7Z" fill="none" />
  <path d="m5.8 8.1 1.5 1.5 3-3.1" fill="none" />
</>);
const _ic_sliders = createIcon('sliders', <>
<circle cx="5.2" cy="4.2" r="1.5" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="10.8" cy="8" r="1.5" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="6.2" cy="11.8" r="1.5" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M2.2 4.2h1.5M6.7 4.2h7.1M2.2 8h7.1M12.3 8h1.5M2.2 11.8h2.5M7.7 11.8h6.1" fill="none" />
  <circle cx="5.2" cy="4.2" r="1.5" fill="none" />
  <circle cx="10.8" cy="8" r="1.5" fill="none" />
  <circle cx="6.2" cy="11.8" r="1.5" fill="none" />
</>);
const _ic_sparkles = createIcon('sparkles', <>
<path d="M7.2 2 8.6 5.8 12.4 7.2 8.6 8.6 7.2 12.4 5.8 8.6 2 7.2 5.8 5.8 7.2 2Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M7.2 2 8.6 5.8 12.4 7.2 8.6 8.6 7.2 12.4 5.8 8.6 2 7.2 5.8 5.8 7.2 2ZM12.5 10.6l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6.6-1.4Z" fill="none" />
</>);
const _ic_sun = createIcon('sun', <>
<circle cx="8" cy="8" r="3" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="8" cy="8" r="3" fill="none" />
  <path d="M8 1.8v1.4M8 12.8v1.4M1.8 8h1.4M12.8 8h1.4M3.6 3.6l1 1M11.4 11.4l1 1M12.4 3.6l-1 1M4.6 11.4l-1 1" fill="none" />
</>);
const _ic_tag = createIcon('tag', <>
<path d="M8.1 2.2H3.6A1.4 1.4 0 0 0 2.2 3.6v4.5l5.7 5.7a1.4 1.4 0 0 0 2 0l3.9-3.9a1.4 1.4 0 0 0 0-2L8.1 2.2Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M8.1 2.2H3.6A1.4 1.4 0 0 0 2.2 3.6v4.5l5.7 5.7a1.4 1.4 0 0 0 2 0l3.9-3.9a1.4 1.4 0 0 0 0-2L8.1 2.2Z" fill="none" />
  <circle cx="5.4" cy="5.4" r="0.8" fill="currentColor" stroke="none" />
</>);
const _ic_trash = createIcon('trash', <>
<path d="M3.8 4.4h8.4l-.6 8.3a1.6 1.6 0 0 1-1.6 1.5H6a1.6 1.6 0 0 1-1.6-1.5l-.6-8.3Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M2.4 4.4h11.2M6 4.4V3a1.2 1.2 0 0 1 1.2-1.2h1.6A1.2 1.2 0 0 1 10 3v1.4" fill="none" />
  <path d="M3.8 4.4l.6 8.3a1.6 1.6 0 0 0 1.6 1.5h4a1.6 1.6 0 0 0 1.6-1.5l.6-8.3M6.7 7.3v4.2M9.3 7.3v4.2" fill="none" />
</>);
const _ic_travel_route = createIcon('travel-route', <>
<rect x="2" y="2.8" width="12" height="10.4" rx="2" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <rect x="2" y="2.8" width="12" height="10.4" rx="2" fill="none" />
  <circle cx="5.2" cy="10.2" r="1.1" fill="currentColor" stroke="none" />
  <circle cx="10.8" cy="5.8" r="1.1" fill="currentColor" stroke="none" />
  <path d="M6.3 10.2h2.2a1.4 1.4 0 0 0 0-2.8H7.5a1.4 1.4 0 0 1 0-1.6h2.2" fill="none" />
</>);
const _ic_trending_down = createIcon('trending-down', <>
<path d="m2 4.6 4 4 2.6-2.6L14 11.4M10.4 11.4H14V7.8" fill="none" />
</>);
const _ic_trending_up = createIcon('trending-up', <>
<path d="m2 11.4 4-4 2.6 2.6L14 4.6M10.4 4.6H14v3.6" fill="none" />
</>);
const _ic_truck = createIcon('truck', <>
<path d="M1.8 4.2h7.6v6.6H1.8V4.2Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M1.8 4.2h7.6v6.6H1.8V4.2ZM9.4 6.2h2.7l2.1 2.2v2.4H9.4V6.2Z" fill="none" />
  <circle cx="4.6" cy="11.6" r="1.5" fill="none" />
  <circle cx="11.6" cy="11.6" r="1.5" fill="none" />
</>);
const _ic_upload = createIcon('upload', <>
<path d="M2.2 10.4h11.6v1.8a1.6 1.6 0 0 1-1.6 1.6H3.8a1.6 1.6 0 0 1-1.6-1.6v-1.8Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M8 9.8V2.2M5.2 5 8 2.2 10.8 5M2.2 10.4v1.8a1.6 1.6 0 0 0 1.6 1.6h8.4a1.6 1.6 0 0 0 1.6-1.6v-1.8" fill="none" />
</>);
const _ic_user = createIcon('user', <>
<circle cx="8" cy="5.2" r="2.4" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M3 14.1a5 5 0 0 1 10 0H3Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="8" cy="5.2" r="2.4" fill="none" />
  <path d="M3 14.1a5 5 0 0 1 10 0" fill="none" />
</>);
const _ic_user_check = createIcon('user-check', <>
<circle cx="6.2" cy="5.2" r="2.3" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M1.9 14.1a4.3 4.3 0 0 1 8.6 0H1.9Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="6.2" cy="5.2" r="2.3" fill="none" />
  <path d="M1.9 14.1a4.3 4.3 0 0 1 8.6 0M10.4 7.8l1.3 1.3 2.6-2.7" fill="none" />
</>);
const _ic_user_plus = createIcon('user-plus', <>
<circle cx="6.2" cy="5.2" r="2.3" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M1.9 14.1a4.3 4.3 0 0 1 8.6 0H1.9Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="6.2" cy="5.2" r="2.3" fill="none" />
  <path d="M1.9 14.1a4.3 4.3 0 0 1 8.6 0M12.3 5.6v3.6M10.5 7.4h3.6" fill="none" />
</>);
const _ic_user_x = createIcon('user-x', <>
<circle cx="6.2" cy="5.2" r="2.3" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M1.9 14.1a4.3 4.3 0 0 1 8.6 0H1.9Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="6.2" cy="5.2" r="2.3" fill="none" />
  <path d="M1.9 14.1a4.3 4.3 0 0 1 8.6 0M11 6.1l2.8 2.8M13.8 6.1 11 8.9" fill="none" />
</>);
const _ic_users = createIcon('users', <>
<circle cx="6.1" cy="5.4" r="2.2" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M1.8 14.1a4.3 4.3 0 0 1 8.6 0H1.8Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="6.1" cy="5.4" r="2.2" fill="none" />
  <path d="M1.8 14.1a4.3 4.3 0 0 1 8.6 0M10.7 3.6a2 2 0 0 1 0 3.7M14.2 14.1a4 4 0 0 0-2.6-3.8" fill="none" />
</>);
const _ic_wallet = createIcon('wallet', <>
<rect x="2" y="3.8" width="12" height="9.8" rx="1.8" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M2 5.4a1.6 1.6 0 0 1 1.6-1.6h8.8A1.6 1.6 0 0 1 14 5.4v6.6a1.6 1.6 0 0 1-1.6 1.6H3.6A1.6 1.6 0 0 1 2 12V5.4Z" fill="none" />
  <path d="M10.4 7.4H14v2.8h-3.6a1.4 1.4 0 0 1 0-2.8ZM4.4 3.8l6.2-1.6a1 1 0 0 1 1.2 1v.6" fill="none" />
</>);
const _ic_wrench = createIcon('wrench', <>
<path d="M10.7 2.4a3.4 3.4 0 0 0-3.3 4.3L2.6 11.5a1.4 1.4 0 0 0 2 2l4.8-4.8a3.4 3.4 0 0 0 4.3-3.3l-2.1 2.1-1.8-.4-.4-1.8 1.3-2.9Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M10.7 2.4a3.4 3.4 0 0 0-3.3 4.3L2.6 11.5a1.4 1.4 0 0 0 2 2l4.8-4.8a3.4 3.4 0 0 0 4.3-3.3l-2.1 2.1-1.8-.4-.4-1.8 1.3-2.9Z" fill="none" />
</>);
const _ic_x_circle = createIcon('x-circle', <>
<circle cx="8" cy="8" r="6.2" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="8" cy="8" r="6.2" fill="none" />
  <path d="m5.8 5.8 4.4 4.4M10.2 5.8l-4.4 4.4" fill="none" />
</>);
const _ic_zap = createIcon('zap', <>
<path d="M9.1 1.7 3.3 8.8h4.2L6.9 14.3l5.8-7.1H8.5l.6-5.5Z" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <path d="M9.1 1.7 3.3 8.8h4.2L6.9 14.3l5.8-7.1H8.5l.6-5.5Z" fill="none" />
</>);
const _ic_zoom_in = createIcon('zoom-in', <>
<circle cx="7.1" cy="7.1" r="4.6" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="7.1" cy="7.1" r="4.6" fill="none" />
  <path d="m10.5 10.5 3.6 3.6M7.1 5.2v3.8M5.2 7.1h3.8" fill="none" />
</>);
const _ic_zoom_out = createIcon('zoom-out', <>
<circle cx="7.1" cy="7.1" r="4.6" fill="currentColor" fillOpacity="0.22" stroke="none" />
  <circle cx="7.1" cy="7.1" r="4.6" fill="none" />
  <path d="m10.5 10.5 3.6 3.6M5.2 7.1h3.8" fill="none" />
</>);

export const Activity: SbuIcon = _ic_activity;
export const AlertCircle: SbuIcon = _ic_alert_circle;
export const AlertTriangle: SbuIcon = _ic_alert_triangle;
export const ArrowDownRight: SbuIcon = _ic_arrow_down_right;
export const ArrowLeftRight: SbuIcon = _ic_arrow_left_right;
export const ArrowRight: SbuIcon = _ic_arrow_right;
export const ArrowUpDown: SbuIcon = _ic_arrow_up_down;
export const ArrowUpRight: SbuIcon = _ic_arrow_up_right;
export const Ban: SbuIcon = _ic_ban;
export const Banknote: SbuIcon = _ic_banknote;
export const Bell: SbuIcon = _ic_bell;
export const BookOpen: SbuIcon = _ic_book_open;
export const Briefcase: SbuIcon = _ic_briefcase;
export const Building: SbuIcon = _ic_building;
export const Building2: SbuIcon = _ic_building;
export const Calculator: SbuIcon = _ic_calculator;
export const Calendar: SbuIcon = _ic_calendar;
export const CalendarCheck: SbuIcon = _ic_calendar_check;
export const CalendarClock: SbuIcon = _ic_calendar_clock;
export const CalendarRange: SbuIcon = _ic_calendar_range;
export const Camera: SbuIcon = _ic_camera;
export const Check: SbuIcon = _ic_check;
export const CheckCircle2: SbuIcon = _ic_check_circle;
export const ChevronDown: SbuIcon = _ic_chevron_down;
export const ChevronLeft: SbuIcon = _ic_chevron_left;
export const ChevronRight: SbuIcon = _ic_chevron_right;
export const ChevronsDownUp: SbuIcon = _ic_chevrons_down_up;
export const ChevronsLeft: SbuIcon = _ic_chevrons_left;
export const ChevronsRight: SbuIcon = _ic_chevrons_right;
export const ChevronsUpDown: SbuIcon = _ic_chevrons_up_down;
export const ChevronUp: SbuIcon = _ic_chevron_up;
export const ClipboardCheck: SbuIcon = _ic_clipboard_check;
export const ClipboardList: SbuIcon = _ic_clipboard_list;
export const Clock: SbuIcon = _ic_clock;
export const Compass: SbuIcon = _ic_compass;
export const Copy: SbuIcon = _ic_copy;
export const CopyPlus: SbuIcon = _ic_copy_plus;
export const Cpu: SbuIcon = _ic_cpu;
export const CreditCard: SbuIcon = _ic_credit_card;
export const DollarSign: SbuIcon = _ic_peso;
export const Peso: SbuIcon = _ic_peso;
export const Download: SbuIcon = _ic_download;
export const ExternalLink: SbuIcon = _ic_external_link;
export const Eye: SbuIcon = _ic_eye;
export const EyeOff: SbuIcon = _ic_eye_off;
export const FileCheck: SbuIcon = _ic_document_check;
export const FileCheck2: SbuIcon = _ic_document_check;
export const FileSpreadsheet: SbuIcon = _ic_document_sheet;
export const FileText: SbuIcon = _ic_document_text;
export const Filter: SbuIcon = _ic_filter;
export const Flame: SbuIcon = _ic_flame;
export const FolderKanban: SbuIcon = _ic_folder_kanban;
export const FolderOpen: SbuIcon = _ic_folder_open;
export const GitCompare: SbuIcon = _ic_git_compare;
export const HardHat: SbuIcon = _ic_hard_hat;
export const Hash: SbuIcon = _ic_hash;
export const HelpCircle: SbuIcon = _ic_help_circle;
export const History: SbuIcon = _ic_history;
export const Info: SbuIcon = _ic_info;
export const KeyRound: SbuIcon = _ic_key;
export const Landmark: SbuIcon = _ic_landmark;
export const Layers: SbuIcon = _ic_layers;
export const LayoutDashboard: SbuIcon = _ic_layout_dashboard;
export const Link2: SbuIcon = _ic_link;
export const ListChecks: SbuIcon = _ic_list_checks;
export const Loader2: SbuIcon = _ic_loader;
export const Lock: SbuIcon = _ic_lock;
export const LogOut: SbuIcon = _ic_log_out;
export const MapPin: SbuIcon = _ic_map_pin;
export const Maximize2: SbuIcon = _ic_maximize;
export const Menu: SbuIcon = _ic_menu;
export const MessageSquare: SbuIcon = _ic_message_square;
export const Minimize2: SbuIcon = _ic_minimize;
export const Minus: SbuIcon = _ic_minus;
export const Moon: SbuIcon = _ic_moon;
export const MoreVertical: SbuIcon = _ic_more_vertical;
export const Package: SbuIcon = _ic_package;
export const Pencil: SbuIcon = _ic_pencil;
export const PenTool: SbuIcon = _ic_pen_nib;
export const Phone: SbuIcon = _ic_phone;
export const Plane: SbuIcon = _ic_travel_route;
export const TravelRoute: SbuIcon = _ic_travel_route;
export const PlayCircle: SbuIcon = _ic_play_circle;
export const Plus: SbuIcon = _ic_plus;
export const Printer: SbuIcon = _ic_printer;
export const Radio: SbuIcon = _ic_radio;
export const Receipt: SbuIcon = _ic_receipt;
export const RefreshCw: SbuIcon = _ic_refresh;
export const Repeat: SbuIcon = _ic_repeat;
export const RotateCcw: SbuIcon = _ic_rotate_ccw;
export const Route: SbuIcon = _ic_route;
export const Save: SbuIcon = _ic_save;
export const Search: SbuIcon = _ic_search;
export const Send: SbuIcon = _ic_send;
export const Settings: SbuIcon = _ic_settings;
export const Shield: SbuIcon = _ic_shield;
export const ShieldAlert: SbuIcon = _ic_shield_alert;
export const ShieldCheck: SbuIcon = _ic_shield_check;
export const SlidersHorizontal: SbuIcon = _ic_sliders;
export const Sparkles: SbuIcon = _ic_sparkles;
export const Sun: SbuIcon = _ic_sun;
export const Tag: SbuIcon = _ic_tag;
export const Trash2: SbuIcon = _ic_trash;
export const TrendingDown: SbuIcon = _ic_trending_down;
export const TrendingUp: SbuIcon = _ic_trending_up;
export const Truck: SbuIcon = _ic_truck;
export const Upload: SbuIcon = _ic_upload;
export const UploadCloud: SbuIcon = _ic_cloud_upload;
export const User: SbuIcon = _ic_user;
export const UserCheck: SbuIcon = _ic_user_check;
export const UserPlus: SbuIcon = _ic_user_plus;
export const Users: SbuIcon = _ic_users;
export const UserX: SbuIcon = _ic_user_x;
export const Wallet: SbuIcon = _ic_wallet;
export const Wrench: SbuIcon = _ic_wrench;
export const X: SbuIcon = _ic_close;
export const XCircle: SbuIcon = _ic_x_circle;
export const Zap: SbuIcon = _ic_zap;
export const ZoomIn: SbuIcon = _ic_zoom_in;
export const ZoomOut: SbuIcon = _ic_zoom_out;
