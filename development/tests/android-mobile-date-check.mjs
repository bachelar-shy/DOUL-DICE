import assert from 'node:assert/strict';
import '../apps/web/mobile/date-parser.js';
const {parse,suffix}=globalThis.DiceMobileDate;
const now=new Date('2026-12-09T20:00:00Z'); // Dec 10, Vietnam.
const accepted=[
 ['tomorrow 3 pm','2026-12-11T15:00'],['tomorrow at 12 am','2026-12-11T00:00'],['today 12 pm','2026-12-10T12:00'],
 ['2026-12-21 15:00','2026-12-21T15:00'],['내일 3시','2026-12-11T15:00'],['내일 오전 3시','2026-12-11T03:00'],['오늘 오후 12시 30분','2026-12-10T12:30'],['내일 15시','2026-12-11T15:00'],
 ['ngày mai lúc 15h','2026-12-11T15:00'],['ngày mai 3 giờ chiều','2026-12-11T15:00'],['hôm nay 8h 30 sáng','2026-12-10T08:30'],['2028-02-29 23:59','2028-02-29T23:59']
];
const rejected=['today','tomorrow 3','ngày mai 3h','2026-02-29 12:00','2026-04-31 12:00','today 24:00','tomorrow 3:60 pm','tomorrow 0 pm','내일 오후 13시','today 10:00 UTC'];
for(const [phrase,local] of accepted){const p=parse(phrase,now);assert.equal(p.local,local,phrase);assert.equal(p.zone,'Asia/Ho_Chi_Minh')}
for(const phrase of rejected)assert.equal(parse(phrase,now).ok,false,phrase);
assert.equal(parse('내일 3시',now).assumption,'korean-workday-pm');
assert.equal(parse('내일 오전 3시',now).assumption,null);
for(const [title,datePhrase] of [['Review drawing','tomorrow 3 pm'],['도면 검토','내일 3시'],['Kiểm tra bản vẽ','ngày mai 15h']]){
 const p=suffix(title+' '+datePhrase,now);assert.equal(p.title,title);assert.equal(p.phrase,datePhrase);assert.equal(p.proposal.local,'2026-12-11T15:00');assert.equal(p.original,title+' '+datePhrase)
}
assert.equal(suffix('tomorrow 3 pm',now),null);assert.equal(suffix('Review tomorrow',now),null);
console.log('DATE PASS '+(accepted.length+rejected.length+7)+' grouped cases; Vietnam date boundary, invalid dates, title suffix and explicit PM assumption');
