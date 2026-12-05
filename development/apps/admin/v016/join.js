// The one-time invitation token is supplied only in the URL fragment.
// Remove it from the visible address/history immediately, and never persist it.
const $=id=>document.getElementById(id);
let token=location.hash.slice(1);history.replaceState(null,'',location.pathname);
const labels={
 en:{language:'Language',title:'Accept invitation',instruction:'Create a password of at least 12 characters to finish registering.',password:'Password',confirm:'Confirm password',submit:'Accept invitation',back:'Back to sign in',invalid:'This invitation is invalid or expired.',mismatch:'Passwords do not match.',ready:'Account {id} is ready. Sign in using your chosen password.',review:'Account {id} requires administrator review before sign-in.',failure:'Registration could not be completed. Contact your administrator.',retry:'Too many requests. Try again later.'},
 ko:{language:'언어',title:'초대 수락',instruction:'12자 이상의 비밀번호를 설정하여 등록을 완료하세요.',password:'비밀번호',confirm:'비밀번호 확인',submit:'초대 수락',back:'로그인 화면으로 돌아가기',invalid:'유효하지 않거나 만료된 초대입니다.',mismatch:'비밀번호가 일치하지 않습니다.',ready:'{id} 계정 등록이 완료되었습니다. 설정한 비밀번호로 로그인하세요.',review:'{id} 계정은 로그인 전에 관리자 확인이 필요합니다.',failure:'등록을 완료하지 못했습니다. 관리자에게 문의하세요.',retry:'요청이 너무 많습니다. 잠시 후 다시 시도하세요.'},
 vi:{language:'Ngôn ngữ',title:'Chấp nhận lời mời',instruction:'Tạo mật khẩu ít nhất 12 ký tự để hoàn tất đăng ký.',password:'Mật khẩu',confirm:'Xác nhận mật khẩu',submit:'Chấp nhận lời mời',back:'Quay lại đăng nhập',invalid:'Lời mời không hợp lệ hoặc đã hết hạn.',mismatch:'Mật khẩu không khớp.',ready:'Tài khoản {id} đã sẵn sàng. Đăng nhập bằng mật khẩu đã chọn.',review:'Tài khoản {id} cần quản trị viên kiểm tra trước khi đăng nhập.',failure:'Không thể hoàn tất đăng ký. Liên hệ quản trị viên.',retry:'Quá nhiều yêu cầu. Thử lại sau.'}
};
let lang='en';try{const v=localStorage.getItem('dice.ui.language');lang=labels[v]?v:(navigator.language||'en').split('-')[0]}catch{}if(!labels[lang])lang='en';
let state=/^[a-f0-9]{64}$/.test(token)?'':'invalid',account='',busy=false;
function draw(){
 const l=labels[lang];document.documentElement.lang=lang;$('join-language').value=lang;document.title='dice · '+l.title;
 for(const [id,key] of [['join-language-label','language'],['join-title','title'],['join-instruction','instruction'],['join-password-label','password'],['join-confirm-label','confirm'],['join-submit','submit'],['join-back','back']])$(id).textContent=l[key];
 $('join-result').textContent=state?l[state].replace('{id}',account):'';
 const finished=['invalid','ready','review'].includes(state);$('join-form').hidden=finished;$('join-submit').disabled=busy
}
$('join-language').onchange=()=>{lang=$('join-language').value;draw()};
$('join-form').onsubmit=async e=>{
 e.preventDefault();if(busy||!token)return;
 if($('join-password').value!==$('join-confirm').value){state='mismatch';draw();return}
 busy=true;state='';draw();
 try{
  const response=await fetch('/api/auth/accept-invitation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,password:$('join-password').value})});
  const result=await response.json();
  if(response.ok){account=result.account_id;state=result.registration_status==='ready'?'ready':'review';token=''}
  else if(response.status===404){state='invalid';token=''}
  else state=response.status===429?'retry':'failure'
 }catch{state='failure'}finally{busy=false;$('join-password').value='';$('join-confirm').value='';draw()}
};draw();
