import type { MetadataRoute } from 'next';

export default function manifest():MetadataRoute.Manifest{
  return {
    name:'Prehall — Before the Exam Hall',
    short_name:'Prehall',
    description:'Timed 250-question nursing council CBT mocks and instant-rationale course drills.',
    start_url:'/',
    scope:'/',
    display:'standalone',
    orientation:'portrait',
    background_color:'#09090b',
    theme_color:'#09090b',
    categories:['education','medical'],
    icons:[
      {src:'/icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},
      {src:'/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'},
      {src:'/icon-maskable-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'},
    ],
    shortcuts:[
      {name:'Mock exams',short_name:'Mocks',url:'/'},
      {name:'Course drills',short_name:'Drills',url:'/drill'},
    ],
  };
}
