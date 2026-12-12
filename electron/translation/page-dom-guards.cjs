// Shared by extraction, asynchronous rendering and mutation notifications.
// Do not inspect draft text to decide whether a region is editable.
const TRANSLATION_DOM_GUARDS = `
  const translationExcluded = 'script,style,noscript,code,pre,textarea,input,select,option,canvas,svg,[contenteditable],[role="textbox"],[aria-hidden="true"],[data-qiye-translation-ui],[data-qiye-translation-output],[data-qiye-companion-host]';
  const skipTranslationNode = (node) => {
    if (!node) return true;
    const doc = node.nodeType === 9 ? node : node.ownerDocument;
    if (String(doc?.designMode).toLowerCase() === 'on') return true;
    const element = node.nodeType === 1 ? node : node.parentElement;
    return Boolean(element && (element.isContentEditable || element.closest(translationExcluded)));
  };
`;
module.exports = { TRANSLATION_DOM_GUARDS };
