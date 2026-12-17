import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { members } from '@/server/mock/members';
import { memoryMemberStore, setMemberStore } from '@/server/store/members';

afterEach(() => cleanup());

// Unit tests keep members in memory, from the sample data; the database store has its
// own tests in tests/db.
setMemberStore(memoryMemberStore(members));
