import { MockRepo } from '../lib/data';
import { contractSuite } from './contract';

contractSuite('mock', () => new MockRepo(), '2026-12-21');
