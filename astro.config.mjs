import { defineConfig } from 'astro/config';

// 배포할 때만 SITE 와 BASE 를 넣는다(.github/workflows/deploy.yml). 이 컴퓨터에서는 / 에서 열린다.
export default defineConfig({
  output: 'static',
  site: process.env.SITE,
  base: process.env.BASE,
});
