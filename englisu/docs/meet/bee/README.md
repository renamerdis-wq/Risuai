# 꿀벌 배달부 교감 시안
BeeTouch.html은 단독 실행본. BeeTouch.mp4는 네 동작 순서 예시로 하트 위치를 고정해 캡처했다. 실제 하트는 HTML에서 확인.
- art 원화 4종, app 투명 WebP 4종. 한 줄 416×416 9컷, 총 3744×416. 폴더 안에서 Node와 sharp로 node pack.cjs 후 node build.cjs 실행.
- 머리 좌우 20px 이상 쓸기, 화면 왼쪽 볼 탭, 오른쪽 꼬리 탭, 600ms 이상 누르면 안기. 손을 떼면 안기를 마친다. 버튼으로도 실행 가능.
- 앱 연결 시 beeTouch(canvas,images,notify) 사용. images 키는 pat,poke,tail,hug. 원본 캔버스 416 정사각, CSS touch-action:pan-y. 화면 이탈 시 dispose(). 동작 줄이기에서는 대표 컷 사용.
- 발 중심 x184, 바닥 y391 부근으로 패킹했다. 앱 대기 첫 컷의 중심보다 약 10px 오른쪽이므로 전환 시 기준점 차이를 보정한다. 딸기 전용 확대 보정은 적용하지 않는다. 시안의 대기는 pat 첫 컷이다.
- 320px Chromium에서 볼, 꼬리, 양방향 쓸기, 길게 누르기와 복귀 확인. 실제 앱 전환, 친구 겹침, 기기 터치는 별도 점검. 수면은 공통 연출 유지.
