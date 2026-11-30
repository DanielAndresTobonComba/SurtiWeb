const SUCCESS_MS = 700;

/**
 * Runs `task` while the button shows a spinner instead of its label (styles in
 * css/styles.css), then a check mark for a moment once it succeeds. On failure
 * the button goes back to normal and the error is rethrown. After a success it
 * stays as a check mark: callers use this right before leaving the screen.
 */
export async function withFeedback(button, task) {
  button.disabled = true;
  button.classList.add('is-loading');
  try {
    const result = await task();
    button.classList.replace('is-loading', 'is-success');
    await new Promise((resolve) => setTimeout(resolve, SUCCESS_MS));
    return result;
  } catch (err) {
    button.disabled = false;
    button.classList.remove('is-loading');
    throw err;
  }
}
