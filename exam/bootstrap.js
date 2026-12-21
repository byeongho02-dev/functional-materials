// GitHub Pages serves the learning site; login and grading stay on the existing same-origin exam server.
const pagesOrigin='https://byeongho02-dev.github.io';
const pagesPath='/functional-materials/exam';
const onPages=location.origin===pagesOrigin&&(location.pathname===pagesPath||location.pathname.startsWith(pagesPath+'/'));
if(onPages){
  const target=new URL('/exam/','https://materials-six-themes-review-bh02.elatedbroth4.chatgpt.site');
  const query=new URL(location.href).searchParams,view=query.get('view');
  target.searchParams.set('view',['student','admin','professor','google'].includes(view)?view:'student');
  if(query.get('setup')==='google')target.searchParams.set('setup','google');
  const panel=document.getElementById('loadingView');
  panel.querySelector('p').textContent='현재 소유자 전용 시험 서버로 연결합니다. 구글 로그인은 최초 연결 설정 후 사용할 수 있습니다.';
  const link=document.createElement('a');link.href=target.href;link.textContent='시험 서버에서 로그인';panel.append(link);
  location.replace(target.href);
}else{
  try{await import('./app.js');}
  catch(error){
    document.querySelector('#loadingView p').textContent='시험 화면을 불러오지 못했습니다. 연결을 확인하고 새로고침해 주세요.';
    console.error('Exam application failed to load',error);
  }
}
