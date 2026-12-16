/**
 * Until real accounts and ID checks exist (Phases 2 and 3), the app runs on
 * sample data. While this is true, screens show small hints for testing, such
 * as the one-time code. TODO(Phase 2): set to false and remove the hints.
 */
export const MOCK_MODE = true;

/** Every one-time code is this in mock mode. */
export const MOCK_CODE = '123456';

/**
 * Mock ID check outcomes, picked by words in the photo's file name:
 * "blur" → unreadable, "unsure" → a person reviews it, "expired" → rejected.
 * Anything else is verified.
 */
export const MOCK_ID_FILE_HINTS = { unreadable: 'blur', pending: 'unsure', rejected: 'expired' };

/** A message containing this fails to send the first time, to show "Not sent". */
export const MOCK_SEND_FAIL_WORD = 'heater';
