import { defineConfig } from 'vitepress'
import Sidebar from './sidebar.json'

// https://vitepress.dev/reference/site-config
export default defineConfig({
  title: "Rust圣经",
  description: "A VitePress Site",
  srcDir: './src',
  themeConfig: {
    search: {
      provider: 'local'
    },
    sidebar: Sidebar,
  },
  ignoreDeadLinks: true,
})
