(()=>{
const M=window.DiceMobile,root=document.getElementById('phase2-workspace');if(!M||!root)return;
const text={en:'Project list and tools',ko:'프로젝트 목록 및 도구',vi:'Danh sách dự án và công cụ'};
function enhance(){if(!root.classList.contains('dice-execution')||!root.querySelector('.execution-sidebar')||root.querySelector('.mobile-project-toggle'))return;const b=M.button(text[M.lang()]||text.en,()=>{const show=root.dataset.mobileProjectList==='false';root.dataset.mobileProjectList=String(show);b.setAttribute('aria-expanded',String(show))},'mobile-project-toggle');root.dataset.mobileProjectList='true';b.setAttribute('aria-expanded','true');root.prepend(b)}
new MutationObserver(enhance).observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
root.addEventListener('click',e=>{if(e.target.closest('.execution-project-row')){root.dataset.mobileProjectList='false';root.querySelector('.mobile-project-toggle')?.setAttribute('aria-expanded','false')}},true);
enhance();
})();
