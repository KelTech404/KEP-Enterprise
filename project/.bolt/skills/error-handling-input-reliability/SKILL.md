---
name: error-handling-input-reliability
description: Conventions for robust error handling and input validation in Bolt apps that use Supabase. Use whenever the user asks to improve reliability, fix error handling, validate inputs, harden forms, or stop silent failures — even if they don't name the skill directly. Also use when building new forms, data-fetching hooks, or edge functions to prevent these issues from being introduced in the first place.
---

# Error Handling and Input Reliability

Standards for making Bolt apps resilient: every failure is surfaced, every input is validated, and no error is silently swallowed.

## Supabase query errors

Every Supabase query returns `{ data, error }`. Always check `error` before using `data`. Never destructure only `data` and discard `error`.

The wrong way — error is swallowed, app proceeds with null data:

```ts
const { data } = await supabase.from('table').select('*');
return data; // null on error, no indication anything went wrong
```

The right way — error is checked and surfaced:

```ts
const { data, error } = await supabase.from('table').select('*');
if (error) throw new Error(`Failed to load: ${error.message}`);
return data;
```

When swallowing the error is intentional (e.g., a non-critical fetch), still log it and provide a fallback — never let it vanish silently:

```ts
const { data, error } = await supabase.from('table').select('*');
if (error) {
  console.warn('Non-critical fetch failed:', error.message);
  return [];
}
return data ?? [];
```

## Promise chains and async operations

Every `.then()` chain needs a `.catch()`. Every `await` in user-facing code needs a `try/catch`. An unhandled rejection leaves buttons disabled, spinners spinning, and users stuck.

```ts
// Bad — unhandled rejection if network fails
supabase.from('table').insert(row).then(({ error }) => {
  if (error) setError(error.message);
});

// Good
try {
  const { error } = await supabase.from('table').insert(row);
  if (error) throw new Error(error.message);
} catch (err) {
  setError(err instanceof Error ? err.message : 'Something went wrong');
} finally {
  setSubmitting(false);
}
```

Always reset loading/submitting state in a `finally` block so the UI never gets stuck, even when the operation throws.

## Input validation

Validate at the boundary — before sending data to the database or an API. Client-side validation is for UX, not security, but it prevents bad data from reaching the server and gives the user immediate feedback.

### Numeric inputs

Never pass `parseFloat()` or `parseInt()` results directly to the database without checking for `NaN`:

```ts
const count = parseFloat(inputValue);
if (isNaN(count) || count < 0) {
  setError('Please enter a valid positive number');
  return;
}
```

### String inputs

Trim whitespace, check for empty strings, and validate format when the expected pattern is known:

```ts
const email = formData.email.trim();
if (!email) {
  setError('Email is required');
  return;
}
```

### Date inputs

Validate the format before concatenating or storing:

```ts
if (!/^\d{4}-\d{2}$/.test(formData.reporting_month)) {
  setError('Please select a valid month');
  return;
}
```

### Array fields

Guard against `null` before calling array methods. Database columns that default to `null` will crash `.join()` or `.map()`:

```ts
const activities = r.social_isolation_activities ?? [];
activities.join('; ');
```

## State management reliability

Never call a state setter during render. If you need to derive state from props or other state, use `useEffect`:

```tsx
// Bad — causes infinite re-render warnings
{items.length === 1 && selected === '' && setSelected(items[0].id)}

// Good
useEffect(() => {
  if (items.length === 1 && selected === '') {
    setSelected(items[0].id);
  }
}, [items, selected]);
```

When a `useEffect` depends on async-loaded data (like a user profile from `useAuth`), include that data in the dependency array. An effect with `[]` that reads async data will run before the data arrives and never re-run:

```tsx
// Bad — profile is undefined on first run, effect never re-runs
useEffect(() => {
  if (!profile?.hasAccess) return;
  loadData();
}, []);

// Good
useEffect(() => {
  if (!profile?.hasAccess) return;
  loadData();
}, [profile?.hasAccess]);
```

## Auth and session reliability

Treat a missing role as unauthorized, not as a default role. Defaulting to a low-privilege role when the role fetch fails can surface data the user shouldn't see. Defaulting to a high-privilege role is a security hole.

```ts
// Bad — grants staff privileges to users with no role row
return data?.role ?? 'staff';

// Good — null means "not yet known" or "not authorized"
return data?.role ?? null;
```

Set `loading(true)` before any async re-authentication so the UI shows a loading state instead of stale data from a previous session.

Wrap `signOut()` in `try/finally` so local state is cleared even if the server call fails:

```ts
async function signOut() {
  try {
    await supabase.auth.signOut();
  } finally {
    setUser(null);
    setRole(null);
    setProfile(null);
  }
}
```

## Edge function error responses

Return generic error messages to the client, not raw database or internal errors. Log the full error server-side for debugging.

```ts
// Bad — leaks schema details
return new Response(JSON.stringify({ error: createError.message }), { status: 500 });

// Good
console.error('Failed to create user:', createError);
return new Response(JSON.stringify({ error: 'Failed to create account' }), { status: 500 });
```

Parse request bodies defensively — `await req.json()` throws on invalid JSON, which produces a confusing 500 instead of a clear 400.

## What to avoid

- Empty `catch {}` blocks that hide failures completely
- Destructuring only `{ data }` from Supabase queries
- `.then()` without `.catch()`
- `parseFloat`/`parseInt` without `isNaN` check
- `.join()` or `.map()` on possibly-null arrays
- State setters called during render
- `useEffect` with `[]` deps that reads async-loaded data
- Defaulting to a privilege level when the real value is unknown
- Returning raw internal errors to the client
