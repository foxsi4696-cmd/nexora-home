const fs = require('fs');
const assert = require('assert');

console.log('=== TEST SUITE: Privacy Policy & User Data Deletion Compliance ===\n');

// 1. Verify privacy.html existence and content
console.log('--- TEST 1: privacy.html Content & Legal Structure ---');
assert.ok(fs.existsSync('privacy.html'), 'privacy.html file must exist');
const privacyHtml = fs.readFileSync('privacy.html', 'utf8');

assert.ok(privacyHtml.includes('Политика конфиденциальности'), 'Must have title "Политика конфиденциальности"');
assert.ok(privacyHtml.includes('03.11.2026'), 'Must have revision date 03.11.2026');
assert.ok(privacyHtml.includes('Жасур'), 'Must have operator Жасур');
assert.ok(privacyHtml.includes('физическое лицо'), 'Must identify operator as physical person');
assert.ok(privacyHtml.includes('Алматы'), 'Must mention Almaty');
assert.ok(!privacyHtml.includes('ТОО «NEXORA Architectural Studio»'), 'Must NOT contain non-existent legal entity');
assert.ok(!privacyHtml.includes('ТОО'), 'Must NOT contain TOO');
assert.ok(!privacyHtml.includes('94-V'), 'Must NOT claim Law 94-V compliance');
assert.ok(!privacyHtml.includes('GDPR'), 'Must NOT claim GDPR compliance');
assert.ok(!privacyHtml.includes('TLS 1.3'), 'Must NOT claim unverified TLS 1.3');
assert.ok(privacyHtml.includes('применимым законодательством Республики Казахстан'), 'Must have neutral statement about RK legislation');
assert.ok(privacyHtml.includes('projects'), 'Must explain storage in projects table');
assert.ok(privacyHtml.includes('project_underlays'), 'Must explain storage in project_underlays table');
assert.ok(privacyHtml.includes('user_prices'), 'Must explain storage in user_prices table');
assert.ok(privacyHtml.includes('Row Level Security') || privacyHtml.includes('RLS'), 'Must mention Row Level Security');
assert.ok(privacyHtml.includes('Удалить мои данные'), 'Must document the in-app "Удалить мои данные" button');
assert.ok(privacyHtml.includes('zasur9099@gmail.com'), 'Must include contact email zasur9099@gmail.com');
assert.ok(!privacyHtml.includes('privacy@nexora.kz'), 'Must NOT include old privacy@nexora.kz email');
assert.ok(!privacyHtml.includes('Foxsi4696@gmail.com'), 'Must NOT include old Foxsi4696@gmail.com email');
assert.ok(privacyHtml.includes('href="index.html"'), 'Must have back link to studio index.html');
console.log('  ✅ PASS: privacy.html contains updated operator, neutral legal statement, deletion instructions and zasur9099@gmail.com');

// 2. Verify links to privacy.html in index.html and nexora-supabase.js
console.log('\n--- TEST 2: Links to privacy.html in Footer and Registration Form ---');
const indexHtml = fs.readFileSync('index.html', 'utf8');
const supaJs = fs.readFileSync('nexora-supabase.js', 'utf8');

assert.ok(indexHtml.includes('href="privacy.html"'), 'index.html must contain link to privacy.html');
assert.ok(supaJs.includes('href="privacy.html"'), 'nexora-supabase.js must contain link to privacy.html');
assert.ok(supaJs.includes('Я согласен с <a href="privacy.html"'), 'Registration form must have consent label with link');
console.log('  ✅ PASS: Links to privacy.html present in site footers and in registration form');

// 3. Verify Registration Checkbox requirement and Login exemption
console.log('\n--- TEST 3: Registration Consent Checkbox Logic ---');
assert.ok(supaJs.includes('supa-consent-checkbox'), 'Checkbox element with id supa-consent-checkbox must exist');
assert.ok(supaJs.includes('Необходимо согласиться с политикой конфиденциальности'), 'Must have Russian validation error when consent is unchecked');

// Verify handleSignUp checks consent
const signUpSnippet = supaJs.substring(supaJs.indexOf('async function handleSignUp'), supaJs.indexOf('async function handleSignUp') + 600);
assert.ok(signUpSnippet.includes('supa-consent-checkbox'), 'handleSignUp must inspect supa-consent-checkbox');
assert.ok(signUpSnippet.includes('Необходимо согласиться с политикой конфиденциальности'), 'handleSignUp must reject without consent');

// Verify handleSignIn does NOT check consent
const signInSnippet = supaJs.substring(supaJs.indexOf('async function handleSignIn'), supaJs.indexOf('async function handleSignIn') + 600);
assert.ok(!signInSnippet.includes('supa-consent-checkbox'), 'handleSignIn must NOT require consent checkbox');
console.log('  ✅ PASS: Consent is mandatory for handleSignUp and optional/not required for handleSignIn');

// 4. Verify "Удалить мои данные" button & deletion workflow
console.log('\n--- TEST 4: "Удалить мои данные" Button & Data Deletion Workflow ---');
assert.ok(supaJs.includes('btn-delete-user-data'), 'Button #btn-delete-user-data must exist in user profile box');
assert.ok(supaJs.includes('handleDeleteUserData'), 'handleDeleteUserData handler must be defined');

// Verify table deletions in handleDeleteUserData
const deleteFunc = supaJs.substring(supaJs.indexOf('async function handleDeleteUserData'), supaJs.indexOf('async function handleDeleteUserData') + 3500);
assert.ok(deleteFunc.includes("'projects'") && deleteFunc.includes('.delete()'), 'Must delete user rows from projects');
assert.ok(deleteFunc.includes("'project_underlays'") && deleteFunc.includes('.delete()'), 'Must delete user rows from project_underlays');
assert.ok(deleteFunc.includes("'user_prices'") && deleteFunc.includes('.delete()'), 'Must delete user rows from user_prices');
assert.ok(deleteFunc.includes('window.confirm'), 'Must require confirmation before deleting');
assert.ok(deleteFunc.includes('zasur9099@gmail.com'), 'Must use zasur9099@gmail.com in post-deletion message');
assert.ok(!deleteFunc.includes('privacy@nexora.kz'), 'Must NOT use old email in handleDeleteUserData');
assert.ok(!deleteFunc.includes('Foxsi4696@gmail.com'), 'Must NOT use old Foxsi4696@gmail.com in handleDeleteUserData');
assert.ok(deleteFunc.includes('Данные удалены. Для удаления аккаунта напишите на ') && deleteFunc.includes('contactEmail'), 'Must show post-deletion message template');
console.log('  ✅ PASS: handleDeleteUserData prompts confirmation and deletes from projects, project_underlays, user_prices with zasur9099@gmail.com');

// 5. Verify security: No service_role key anywhere in client code
console.log('\n--- TEST 5: Security Boundary Check (No service_role in client) ---');
const clientFiles = ['index.html', 'nexora-supabase.js', 'nexora-data.js', 'nexora-floors-roof.js', 'privacy.html', 'licenses.html', 'vendor/supabase.min.js'];
for (const f of clientFiles) {
  const content = fs.readFileSync(f, 'utf8');
  assert.ok(!content.includes('service_role'), `${f} must NOT contain service_role`);
  assert.ok(!content.includes('SUPABASE_SERVICE_ROLE_KEY'), `${f} must NOT contain SUPABASE_SERVICE_ROLE_KEY`);
}
console.log('  ✅ PASS: Strict security maintained — zero service_role keys in client files');

// 6. Verify Villa Estimate remains intact
console.log('\n--- TEST 6: Villa Baseline Estimate Intact ---');
const Store = require('./nexora-data.js');
Store.init();
const est = Store.recalculateEstimate();
assert.strictEqual(est.summary.grandTotal, 66120000, 'Villa estimate must remain 66 120 000 ₸');
console.log('  ✅ PASS: Villa estimate grandTotal is exactly 66 120 000 ₸');

console.log('\n======================================================');
console.log('ALL PRIVACY & DATA DELETION COMPLIANCE TESTS PASSED!');
console.log('======================================================');
