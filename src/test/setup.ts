import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// Vitest isolates each test file in its own environment, so every file starts
// with a fresh in-memory IndexedDB.
afterEach(cleanup)
