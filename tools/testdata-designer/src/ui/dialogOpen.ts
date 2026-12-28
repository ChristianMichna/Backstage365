/** True while a modal dialog is open: the keys then belong to it, not to the canvas or the layout. The column list of a card is none, the plan stays usable. */
export function dialogOpen(): boolean {
    return document.querySelector("dialog[open]") !== null;
}

/** True while a menu (the File menu, the canvas menu, the dock overflow menu) or the panel of a value (its calendar) is open: the keys then belong to it. */
export function menuOpen(): boolean {
    return document.querySelector("[role=menu], [data-floating-panel]") !== null;
}
