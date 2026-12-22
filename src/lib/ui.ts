// Class lists the night pages share: one width, one rhythm, one kind of button.
export const wrap = "mx-auto w-full max-w-6xl px-4 sm:px-6";
export const section = `${wrap} py-16 md:py-24`;
export const h2 = "text-3xl font-semibold tracking-[-0.03em] text-balance md:text-5xl";
const pill = "inline-flex h-11 shrink-0 items-center rounded-full px-5 text-[15px] font-medium transition-transform duration-100 active:scale-97";
export const white = `${pill} bg-white text-black`;
export const dark = `${pill} bg-panel text-ink`;
export const link = "text-ink underline decoration-white/35 underline-offset-[3px] hover:decoration-white";
// A screenshot of the app on the computer: black meets black, so a 1px edge draws the window.
export const plate = "block w-full overflow-hidden rounded-2xl border border-line bg-surface md:rounded-[28px]";
// The summary of a <details> that holds the reference: the hosts, the certificate.
export const more = "w-fit cursor-pointer text-[15px] font-medium text-muted marker:text-faint hover:text-ink";
