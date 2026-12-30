/** 배포 주소의 앞부분까지 붙인 경로 */
export const path = (p = '') => `${import.meta.env.BASE_URL.replace(/\/$/, '')}/${p.replace(/^\//, '')}`;
