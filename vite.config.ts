import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import wedding from './shared/wedding.json'

const escape = (value: string) => value.replace(/[&<>"']/g, (character) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!)

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['VITE_', 'VERCEL_'])
  const origin = env.VITE_SITE_URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + env.VERCEL_PROJECT_PRODUCTION_URL : '')
  const shortNames = (wedding.groomShortName || wedding.groomName) + ' & ' + (wedding.brideShortName || wedding.brideName)
  const title = 'The Wedding of ' + shortNames
  const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: wedding.timeZone }).format(new Date(wedding.date))
  const description = 'Join ' + wedding.groomName + ' and ' + wedding.brideName + ' on ' + date + ' at ' + wedding.venue + ', ' + wedding.location + '.'
  const image = origin ? new URL(wedding.socialImage, origin).href : wedding.socialImage
  const tag = (attribute: 'name' | 'property', key: string, value: string) =>
    '<meta ' + attribute + '="' + key + '" content="' + escape(value) + '">'

  return {
    plugins: [react(), {
      name: 'wedding-metadata',
      transformIndexHtml(html) {
        const tags = [
          '<title>' + escape(title) + '</title>',
          tag('name', 'description', description),
          tag('name', 'theme-color', wedding.themeColor),
          tag('property', 'og:type', 'website'),
          tag('property', 'og:title', title),
          tag('property', 'og:description', description),
          tag('property', 'og:image', image),
          tag('property', 'og:image:alt', 'The bride and groom in a palace garden'),
          tag('property', 'og:image:width', '1200'),
          tag('property', 'og:image:height', '630'),
          tag('name', 'twitter:card', 'summary_large_image'),
          tag('name', 'twitter:title', title),
          tag('name', 'twitter:description', description),
          tag('name', 'twitter:image', image),
          tag('name', 'twitter:image:alt', 'The bride and groom in a palace garden'),
        ]
        if (origin) {
          tags.push('<link rel="canonical" href="' + escape(new URL('/', origin).href) + '">')
          tags.push(tag('property', 'og:url', new URL('/', origin).href))
        }
        return html.replace('<!-- wedding-metadata -->', tags.join('\n    '))
      },
    }],
    build: {
      target: 'es2020',
      cssMinify: true,
    },
  }
})
