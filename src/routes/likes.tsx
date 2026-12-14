import { createFileRoute, redirect } from '@tanstack/react-router';
export const Route = createFileRoute('/likes')({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: 'Free Fire Likes — ARAFAT SHOP' },
    { name: 'description', content: 'Choose a Free Fire likes package at ARAFAT SHOP.' },
    { property: 'og:title', content: 'Free Fire Likes — ARAFAT SHOP' },
    { property: 'og:description', content: 'Free Fire profile likes and custom packs.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  beforeLoad: () => { throw redirect({ to: '/category/$slug', params: { slug: 'ff-id-like' }, statusCode: 301 }); },
});
