import type { Metadata,Viewport } from 'next';
import OfflineSupport from '@/components/OfflineSupport';
import './globals.css';
export const metadata:Metadata={title:'Nursing Practice · Council exam preparation',description:'Focused nursing exam practice. Ten mixed-course CBTs, one question at a time.',robots:{index:false,follow:false}};
export const viewport:Viewport={width:'device-width',initialScale:1,themeColor:'#103e40'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en-GB"><body><OfflineSupport/>{children}</body></html>;}
