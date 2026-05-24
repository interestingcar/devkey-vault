#!/usr/bin/env node

import Enquirer from 'enquirer';
import clipboardy from 'clipboardy';
import { createClient } from '@supabase/supabase-js';

const enquirer = new Enquirer();

// Securely read credentials from the laptop's environment variables
const SUPABASE_URL = process.env.DEVKEY_URL;
const SUPABASE_ANON_KEY = process.env.DEVKEY_ANON_KEY;

// Only initialize the client if credentials are present to avoid startup crashes
const supabase = (SUPABASE_URL && SUPABASE_ANON_KEY) 
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) 
  : null;

let currentUserSession = null;

async function run() {
  console.clear();
  console.log('\x1b[36m%s\x1b[0m', '🔑 DEVKEY VAULT — CLOUD CLI CREDENTIAL MANAGER\n');
  
  // Safety check: Guide the user on how to set keys if they forgot
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    console.log('\x1b[31mError: Missing DevKey Cloud Credentials!\x1b[0m');
    console.log('Please define your database environment variables first:\n');
    console.log('  export DEVKEY_URL="your-supabase-url"');
    console.log('  export DEVKEY_ANON_KEY="your-supabase-anon-key"\n');
    process.exit(1);
  }

  if (!currentUserSession) {
    await showAuthMenu();
  } else {
    await showMainMenu();
  }
}

// === USER AUTHENTICATION UI ===
async function showAuthMenu() {
  const choice = await enquirer.prompt({
    type: 'select',
    name: 'action',
    message: 'Welcome to DevKey Vault. Please sign in or create an account:',
    choices: [' Log In', ' Sign Up / Register', '[x] Exit']
  });

  if (choice.action === '[x] Exit') process.exit(0);

  const credentials = await enquirer.prompt([
    { type: 'input', name: 'email', message: 'Enter your email address:' },
    { type: 'password', name: 'password', message: 'Enter your password (hidden):' }
  ]);

  if (choice.action === ' Log In') {
    const { data, error } = await supabase.auth.signInWithPassword(credentials);
    if (error) {
      console.log(`\n\x1b[31mError logging in: ${error.message}\x1b[0m`);
      await waitAndReturn(showAuthMenu);
    } else {
      currentUserSession = data.user;
      await run();
    }
  } else {
    const { data, error } = await supabase.auth.signUp(credentials);
    if (error) {
      console.log(`\n\x1b[31mError signing up: ${error.message}\x1b[0m`);
      await waitAndReturn(showAuthMenu);
    } else {
      // Email confirmation is disabled in your Supabase UI, so they are logged in instantly
      console.log('\n\x1b[32mRegistration complete! Account created successfully.\x1b[0m');
      currentUserSession = data.user;
      await run();
    }
  }
}

// === MAIN DASHBOARD MENU ===
async function showMainMenu() {
  console.clear();
  console.log('\x1b[36m%s\x1b[0m', `Logged in as: ${currentUserSession.email}\n`);

  const choice = await enquirer.prompt({
    type: 'select',
    name: 'action',
    message: 'Select an operation:',
    choices: ['[+] Add New Key', '[•] View Stored Keys', '[-] Delete a Key', '[o] Log Out', '[x] Exit']
  });

  switch (choice.action) {
    case '[+] Add New Key':
      await addNewKey();
      break;
    case '[•] View Stored Keys':
      await viewKeysDashboard();
      break;
    case '[-] Delete a Key':
      await deleteKeyDashboard();
      break;
    case '[o] Log Out':
      await supabase.auth.signOut();
      currentUserSession = null;
      await run();
      break;
    default:
      process.exit(0);
  }
}

// === CRUD ACTIONS ===
async function addNewKey() {
  const form = await enquirer.prompt([
    { type: 'input', name: 'key_name', message: 'Enter Key Identifier Name (e.g. Stripe Live Key):' },
    { type: 'password', name: 'secret_value', message: 'Paste Secret Key Value (hidden):' },
    { type: 'input', name: 'description', message: 'Enter brief usage description:' }
  ]);

  const { error } = await supabase.from('user_secrets').insert([
    {
      user_id: currentUserSession.id,
      key_name: form.key_name.trim(),
      secret_value: form.secret_value.trim(),
      description: form.description.trim()
    }
  ]);

  if (error) {
    console.log(`\n\x1b[31mFailed to save credential: ${error.message}\x1b[0m`);
  } else {
    console.log(`\n\x1b[32mSuccessfully synchronized and isolated ${form.key_name} to cloud storage!\x1b[0m`);
  }
  await waitAndReturn(showMainMenu);
}

async function viewKeysDashboard() {
  const { data: keys, error } = await supabase.from('user_secrets').select('id, key_name, description');

  if (error) {
    console.log(`\n\x1b[31mError downloading data: ${error.message}\x1b[0m`);
    return await waitAndReturn(showMainMenu);
  }

  if (keys.length === 0) {
    console.log('\n\x1b[33mNo credentials currently stored on this account.\x1b[0m');
    return await waitAndReturn(showMainMenu);
  }

  const selectPrompt = await enquirer.prompt({
    type: 'select',
    name: 'target',
    message: 'Select a credential item to copy to clipboard:',
    choices: [...keys.map(k => k.key_name), '[ Back to Main Menu ]']
  });

  if (selectPrompt.target === '[ Back to Main Menu ]') return showMainMenu();

  const selectedItem = keys.find(k => k.key_name === selectPrompt.target);
  
  const { data: fullSecret } = await supabase
    .from('user_secrets')
    .select('secret_value')
    .eq('id', selectedItem.id)
    .single();

  if (fullSecret) {
    await clipboardy.write(fullSecret.secret_value);
    console.log(`\n\x1b[32mCopied secret for "${selectedItem.key_name}" to clipboard!\x1b[0m`);
    console.log(' \x1b[2m(Clipboard data auto-wipes in 15 seconds for protection)\x1b[0m');
    
    setTimeout(async () => {
      await clipboardy.write('');
    }, 15000);
  }
  await waitAndReturn(showMainMenu);
}

async function deleteKeyDashboard() {
  const { data: keys, error } = await supabase.from('user_secrets').select('id, key_name');

  if (error || keys.length === 0) {
    console.log('\n\x1b[31mNo keys available to modify.\x1b[0m');
    return await waitAndReturn(showMainMenu);
  }

  const selection = await enquirer.prompt({
    type: 'select',
    name: 'target',
    message: 'Select a target key to permanently delete from cloud:',
    choices: [...keys.map(k => k.key_name), '[ Cancel ]']
  });

  if (selection.target !== '[ Cancel ]') {
    const targetItem = keys.find(k => k.key_name === selection.target);
    await supabase.from('user_secrets').delete().eq('id', targetItem.id);
    console.log(`\n\x1b[31mSuccessfully wiped ${selection.target} from data nodes.\x1b[0m`);
  }
  await waitAndReturn(showMainMenu);
}

async function waitAndReturn(nextFunc) {
  await enquirer.prompt({ type: 'input', name: 'ok', message: '\nPress Enter to continue...' });
  await nextFunc();
}

run();

