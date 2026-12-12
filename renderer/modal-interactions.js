(() => {
  const stack = [], metadata = new WeakMap();
  const visible = element => Boolean(element?.isConnected && element.checkVisibility({ checkVisibilityCSS: true }));
  const focusables = modal => [...modal.querySelectorAll('button,input,select,textarea,a[href],summary,[tabindex]')]
    .filter(e => !e.disabled && e.tabIndex >= 0 && !e.closest('[inert]') && visible(e));
  const top = () => stack.filter(e => e.classList.contains('is-open')).at(-1);
  const snapshot = modal => JSON.stringify([...modal.querySelectorAll('form input,form select,form textarea')]
    .filter(e => !['submit','button','search'].includes(e.type))
    .map(e => [e.id || e.name,e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.value]));
  function opened(modal) {
    const index = stack.indexOf(modal); if (index >= 0) stack.splice(index,1);
    stack.push(modal);
    metadata.set(modal,{ opener:document.activeElement, initial:snapshot(modal) });
    setTimeout(() => {
      if (top() !== modal) return;
      const first = modal.querySelector('[data-modal-autofocus]');
      (visible(first) ? first : focusables(modal)[0])?.focus();
    },60);
  }
  function closed(modal, options = {}) {
    modal.querySelector('.modal-close-guard')?.remove();
    const index=stack.indexOf(modal); if(index>=0)stack.splice(index,1);
    if (options.restoreFocus === false) return;
    const opener=metadata.get(modal)?.opener;
    queueMicrotask(()=>{
      const active=top();
      if(visible(opener)&&(!active||active.contains(opener))) opener.focus();
      else if(active) focusables(active)[0]?.focus();
    });
  }
  async function requestClose(modal) {
    if (!modal || modal.getAttribute('aria-busy') === 'true') return;
    const draft=window.QiyeFormDrafts?.session(modal);
    await draft?.ready;
    const dirty=draft ? draft.dirty() : metadata.get(modal)?.initial !== snapshot(modal);
    if(!dirty) { closeModal(modal); return; }
    const existing=modal.querySelector('.modal-close-guard');
    if(existing){existing.querySelector('button')?.focus();return;}
    const previous=document.activeElement;
    const guard=document.createElement('div');guard.className='modal-close-guard';guard.setAttribute('role','alert');
    const text=document.createElement('p');text.textContent='还有未保存的修改。';
    const actions=document.createElement('div');actions.className='modal-guard-actions';
    function button(label,run){const b=document.createElement('button');b.type='button';b.className='secondary-button compact-button';b.textContent=label;
      b.addEventListener('click',async()=>{actions.querySelectorAll('button').forEach(e=>e.disabled=true);try{await run();}catch{ text.textContent='草稿未能保存，输入已保留，请继续编辑后重试。'; }finally{actions.querySelectorAll('button').forEach(e=>e.disabled=false);}});actions.append(b);return b;}
    const stay=button('继续编辑',()=>{guard.remove();if(visible(previous))previous.focus();});
    stay.dataset.modalContinue='true';
    if(draft){const keep=button('保留草稿并关闭',async()=>{await draft.flush();closeModal(modal);});keep.dataset.modalKeep='true';}
    const discard=button('放弃修改并关闭',async()=>{await draft?.discard();closeModal(modal);});discard.dataset.modalDiscard='true';
    guard.append(text,actions);modal.querySelector('.modal-card').append(guard);guard.scrollIntoView({block:'nearest'});stay.focus();
  }
  window.addEventListener('keydown',event=>{
    const modal=top();if(!modal||event.key!=='Tab'||event.defaultPrevented)return;
    const list=focusables(modal),first=list[0],last=list.at(-1);
    if(!first){event.preventDefault();return;}
    if(event.shiftKey&&(document.activeElement===first||!modal.contains(document.activeElement))){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&(document.activeElement===last||!modal.contains(document.activeElement))){event.preventDefault();first.focus();}
  });
  document.addEventListener('focusin',event=>{const modal=top();if(modal&&!modal.contains(event.target))focusables(modal)[0]?.focus();});
  window.QiyeModals={opened,closed,requestClose,top};
})();
