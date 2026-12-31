import { Suspense } from 'react';
import { OverviewView } from '../components/views/OverviewView';

export default function Page() {
  return <Suspense fallback={null}><OverviewView /></Suspense>;
}
