'use client';
import { useEffect } from 'react';
export default function OfflineSupport(){useEffect(()=>{if('serviceWorker'in navigator&&process.env.NODE_ENV==='production')navigator.serviceWorker.register('/service-worker.js').catch(()=>{});},[]);return null;}
