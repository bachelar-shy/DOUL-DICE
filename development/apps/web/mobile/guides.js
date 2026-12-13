// Independent per-feature onboarding. Account-local, optional and no changes to server data.
(()=>{
const M=window.DiceMobile,app=document.getElementById('app');if(!M||!app)return;
const copy={
 en:{messages:'Swipe a chat for quick actions. Press and hold a message to reply, react or edit your own message.',contacts:'Find authorized coworkers or browse your organization. Open a profile to start a chat.',tasks:'Add a task here. Review its deadline, owner and category before saving.',calendar:'Create an event here. Use Calendars to choose the calendars you can access.',guests:'Search authorized coworkers and add guests. Check the available calendar information before saving.',mail:'Open folders or compose a draft. Review recipients and save the draft before leaving.',meetings:'Start or schedule an internal meeting. Microphone and camera access require your permission.',projects:'Choose an authorized project and open its tools. Your role determines which records you can change.'},
 ko:{messages:'대화를 밀어 빠른 기능을 사용하세요. 메시지를 길게 누르면 답글, 반응 또는 본인 메시지 수정이 가능합니다.',contacts:'권한이 있는 직원을 검색하거나 조직을 탐색하세요. 프로필에서 대화를 시작할 수 있습니다.',tasks:'여기에서 업무를 등록하세요. 저장 전 기한, 담당자, 분류를 확인하세요.',calendar:'여기에서 일정을 등록하세요. 캘린더 목록에서 접근 가능한 일정을 선택할 수 있습니다.',guests:'권한이 있는 직원을 검색하여 참석자를 추가하세요. 저장 전 확인 가능한 일정 정보를 검토하세요.',mail:'메일함을 선택하거나 초안을 작성하세요. 수신자를 확인하고 초안을 저장하세요.',meetings:'사내 회의를 시작하거나 예약하세요. 마이크와 카메라 사용에는 허용이 필요합니다.',projects:'권한이 있는 프로젝트를 선택하고 도구를 이용하세요. 수정 가능 범위는 역할에 따릅니다.'},
 vi:{messages:'Vuốt cuộc trò chuyện để mở thao tác nhanh. Nhấn giữ tin nhắn để trả lời, phản ứng hoặc sửa tin của bạn.',contacts:'Tìm đồng nghiệp được phép xem hoặc duyệt tổ chức. Mở hồ sơ để trò chuyện.',tasks:'Thêm công việc tại đây. Kiểm tra hạn, người phụ trách và danh mục trước khi lưu.',calendar:'Tạo sự kiện tại đây. Chọn lịch bạn có quyền truy cập trong Danh sách lịch.',guests:'Tìm và thêm đồng nghiệp được phép. Kiểm tra thông tin lịch có thể xem trước khi lưu.',mail:'Mở thư mục hoặc soạn bản nháp. Kiểm tra người nhận và lưu bản nháp trước khi rời.',meetings:'Bắt đầu hoặc lên lịch cuộc họp nội bộ. Micrô và camera cần sự cho phép của bạn.',projects:'Chọn dự án được phép và mở công cụ. Vai trò xác định dữ liệu bạn có thể sửa.'}
};
const selectors={messages:'#mobile-chat-filters',contacts:'#contact-filter',tasks:'#mobile-create-button',calendar:'#mobile-create-button',guests:'.dc-event-editor[open] .dc-attendees input[type=search]',mail:'#mobile-create-button',meetings:'#mtg-start-new',projects:'.mobile-project-toggle'};
function visible(n){if(!n||n.disabled||!n.isConnected||!n.getClientRects().length)return false;const b=n.getBoundingClientRect();return b.width>0&&b.height>0&&b.bottom>0&&b.top<innerHeight&&b.right>0&&b.left<innerWidth}
function target(){
 const modal=[...document.querySelectorAll('dialog[open]')].at(-1);
 if(modal){if(modal.matches('.dc-event-editor'))return ['guests',modal.querySelector('.dc-attendees input[type=search]')];return []}
 const k=M.active();
 if(!M.authorized(k)||k==='messages'&&!app.classList.contains('rooms-open')||k==='tasks'&&app.dataset.mobileTaskPage==='detail'||k==='mail'&&document.getElementById('phase2-workspace').dataset.mailReader==='true')return [];
 return [k,document.querySelector(selectors[k]||'.no-guide-target')]
}
function show(force=false){
 if(!M.actor()||app.classList.contains('hidden'))return false;
 const [k,n]=target();if(!k||!visible(n))return false;
 if(k==='messages'&&!force)return false;const message=(copy[M.lang()]||copy.en)[k];if(!message)return false;
 return M.hint(n,'feature-v1-'+k,message,force)===true
}
let queued=false;
function schedule(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;M.refreshHint();show()})}
const obs=new MutationObserver(schedule);
obs.observe(app,{childList:true,subtree:true,attributes:true,attributeFilter:['class','data-nav','data-mobile-task-page','hidden','open','disabled']});
obs.observe(document.body,{childList:true,attributes:true,subtree:true,attributeFilter:['open','hidden']});
document.addEventListener('dice-navigation-change',schedule);document.addEventListener('change',e=>{if(e.target.id==='ui-language')schedule()});window.addEventListener('resize',schedule);window.addEventListener('scroll',schedule,true);
window.DiceMobileGuides={replay:()=>show(true),schedule};
schedule();
})();
