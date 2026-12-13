// 공동 진행자: 초대를 수락한 사람은 초대한 사람(owner)의 회차를 보고 고칠 수 있다.
// $USER 자리에 로그인한 사용자 id를 넣어 쓰는 SQL 조건
export const ACCESS = (col: string, param: string) =>
  `${col} in (select ${param}::bigint union select m.owner_id from members m join users u on lower(u.email) = lower(m.email) where u.id = ${param}::bigint and m.status = 'joined')`;
