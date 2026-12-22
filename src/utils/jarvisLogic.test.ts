import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CUSTOM_DEFAULT_MODEL,
  DEFAULT_CUSTOM_BASE_URL,
  DEFAULT_NVIDIA_ENDPOINT,
  DEFAULT_OPENAI_BASE_URL,
  DEFAULT_SETTINGS,
  GEMINI_DEFAULT_MODEL,
  KIRO_DEFAULT_CODE_MODEL,
  KIRO_DEFAULT_GENERAL_MODEL,
  NVIDIA_PRIMARY_MODEL,
  OPENAI_DEFAULT_CHAT_MODEL,
  buildProactiveGreeting,
  computeBrainStateMetrics,
  createMessage,
  createSimulatedSession,
  deriveUserNameFromEmail,
  deserializeMessages,
  deserializeSettings,
  generateBrainGeometry,
  getProviderDisplayLabel,
  groupModelsByFamily,
  inferDirectProviderForModel,
  inferModelFamily,
  isPrivateOrReservedIp,
  normalizeFetchedModels,
  parseImageSlashCommand,
  resolveActiveModel,
  resolveGreetingName,
  resolveKiroRoute,
  validateExternalAiBaseUrl,
  validateLoginCredentials,
  validateNvidiaEndpoint,
  validateOpenAiBaseUrl,
  validateOpenAiVideoId,
} from './jarvisLogic';

test('validateLoginCredentials rejects empty or malformed fields and accepts valid credentials', () => {
  const empty = validateLoginCredentials('', '');
  assert.equal(empty.valid, false);
  assert.ok(empty.emailError);
  assert.ok(empty.passwordError);

  const badEmail = validateLoginCredentials('not-an-email', '123456');
  assert.equal(badEmail.valid, false);
  assert.ok(badEmail.emailError);
  assert.equal(badEmail.passwordError, null);

  const shortPass = validateLoginCredentials('tony@stark.ind', '12');
  assert.equal(shortPass.valid, false);
  assert.equal(shortPass.emailError, null);
  assert.ok(shortPass.passwordError);

  const valid = validateLoginCredentials('tony@stark.ind', 'jarvis2026');
  assert.equal(valid.valid, true);
  assert.equal(valid.emailError, null);
  assert.equal(valid.passwordError, null);
});

test('deriveUserNameFromEmail and createSimulatedSession build clean session metadata', () => {
  assert.equal(deriveUserNameFromEmail('tony.stark@stark.ind'), 'Tony Stark');
  const session = createSimulatedSession('PEPPER_POTTS@stark.ind');
  assert.equal(session.email, 'pepper_potts@stark.ind');
  assert.equal(session.name, 'Pepper Potts');
  assert.ok(session.token.startsWith('jarvis_proto_'));
});

test('validateNvidiaEndpoint permits official NVIDIA NIM HTTPS endpoints and blocks SSRF targets', () => {
  const defaultCheck = validateNvidiaEndpoint(DEFAULT_NVIDIA_ENDPOINT);
  assert.equal(defaultCheck.valid, true);

  const subdomainCheck = validateNvidiaEndpoint(
    'https://ai.api.nvidia.com/v1/chat/completions',
  );
  assert.equal(subdomainCheck.valid, true);

  const httpRejected = validateNvidiaEndpoint(
    'http://integrate.api.nvidia.com/v1/chat/completions',
  );
  assert.equal(httpRejected.valid, false);

  const loopbackRejected = validateNvidiaEndpoint('https://127.0.0.1:8080/v1');
  assert.equal(loopbackRejected.valid, false);

  const metadataRejected = validateNvidiaEndpoint(
    'https://169.254.169.254/latest/meta-data',
  );
  assert.equal(metadataRejected.valid, false);

  const arbitraryHostRejected = validateNvidiaEndpoint(
    'https://evil.example.com/v1/chat/completions',
  );
  assert.equal(arbitraryHostRejected.valid, false);
});

test('resolveActiveModel and settings deserialization default to Custom Gateway URL Base and preserve provider configs', () => {
  assert.equal(DEFAULT_SETTINGS.provider, 'custom');
  assert.equal(DEFAULT_SETTINGS.customBaseUrl, DEFAULT_CUSTOM_BASE_URL);
  assert.equal(resolveActiveModel(DEFAULT_SETTINGS), CUSTOM_DEFAULT_MODEL);
  assert.equal(NVIDIA_PRIMARY_MODEL, 'nvidia/nemotron-3.5-super-vl-120b-a12b');

  const geminiSettings = {
    ...DEFAULT_SETTINGS,
    provider: 'gemini' as const,
  };
  assert.equal(resolveActiveModel(geminiSettings), GEMINI_DEFAULT_MODEL);

  const nvidiaSettings = {
    ...DEFAULT_SETTINGS,
    provider: 'nvidia' as const,
    nvidiaModel: 'custom',
    customNvidiaModel: 'nvidia/nemotron-3-super-120b-a12b',
  };
  assert.equal(
    resolveActiveModel(nvidiaSettings),
    'nvidia/nemotron-3-super-120b-a12b',
  );

  const restored = deserializeSettings(JSON.stringify(nvidiaSettings));
  assert.equal(restored.provider, 'nvidia');
  assert.equal(restored.customNvidiaModel, 'nvidia/nemotron-3-super-120b-a12b');

  const fallback = deserializeSettings('{invalid json');
  assert.equal(fallback.provider, 'custom');
  assert.equal(fallback.customModel, CUSTOM_DEFAULT_MODEL);
});

test('message serialization and deserialization round-trips valid chat entries', () => {
  const m1 = createMessage('user', 'Olá Jarvis', { source: 'voice' });
  const m2 = createMessage('assistant', 'Olá! Como posso ajudar?', {
    provider: 'gemini',
    model: GEMINI_DEFAULT_MODEL,
  });

  const restored = deserializeMessages(JSON.stringify([m1, m2, { bad: true }]));
  assert.equal(restored.length, 2);
  assert.equal(restored[0].content, 'Olá Jarvis');
  assert.equal(restored[0].source, 'voice');
  assert.equal(restored[1].role, 'assistant');
});

test('generateBrainGeometry and computeBrainStateMetrics produce finite neural coordinates and reactive states', () => {
  const { particles, edges } = generateBrainGeometry(120, 42);
  assert.equal(particles.length, 120);
  assert.ok(edges.length > 40);

  for (const p of particles) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
  }

  const idle = computeBrainStateMetrics('idle', 1.0, 0);
  const listening = computeBrainStateMetrics('listening', 1.0, 0.7);
  const speaking = computeBrainStateMetrics('speaking', 1.0, 0.9);
  const thinking = computeBrainStateMetrics('thinking', 1.0, 0);

  assert.ok(speaking.pulseAmplitude > idle.pulseAmplitude);
  assert.ok(listening.glowStrength > idle.glowStrength);
  assert.ok(thinking.rotationSpeed > idle.rotationSpeed);
  assert.notDeepEqual(listening.primaryRgb, speaking.primaryRgb);
});

test('validateOpenAiBaseUrl, validateOpenAiVideoId, and OpenAI provider resolution enforce security and defaults', () => {
  assert.equal(validateOpenAiBaseUrl(DEFAULT_OPENAI_BASE_URL).valid, true);
  assert.equal(validateOpenAiBaseUrl('http://api.openai.com/v1').valid, false);
  assert.equal(validateOpenAiBaseUrl('https://127.0.0.1/v1').valid, false);
  assert.equal(validateOpenAiBaseUrl('https://evil.example.com/v1').valid, false);

  assert.equal(validateOpenAiVideoId('video_abc123_XYZ-9'), true);
  assert.equal(validateOpenAiVideoId('../secrets'), false);
  assert.equal(validateOpenAiVideoId('vid/../../etc'), false);

  const openaiSettings = {
    ...DEFAULT_SETTINGS,
    provider: 'openai' as const,
    openaiModel: 'gpt-4o',
  };
  assert.equal(resolveActiveModel(openaiSettings), 'gpt-4o');
  const restored = deserializeSettings(JSON.stringify(openaiSettings));
  assert.equal(restored.provider, 'openai');
  assert.equal(restored.openaiModel, 'gpt-4o');

  const defaultOpenAi = {
    ...DEFAULT_SETTINGS,
    provider: 'openai' as const,
  };
  assert.equal(resolveActiveModel(defaultOpenAi), OPENAI_DEFAULT_CHAT_MODEL);

  assert.equal(
    parseImageSlashCommand('/imagem um robô futurista azul'),
    'um robô futurista azul',
  );
  assert.equal(parseImageSlashCommand('olá jarvis'), null);
});

test('validateExternalAiBaseUrl and isPrivateOrReservedIp allow public HTTPS gateways and block SSRF targets', () => {
  const openrouter = validateExternalAiBaseUrl('https://openrouter.ai/api/v1/');
  assert.equal(openrouter.valid, true);
  assert.equal(openrouter.normalizedUrl, 'https://openrouter.ai/api/v1');

  const tokenShopBare = validateExternalAiBaseUrl('https://token-shop.online');
  assert.equal(tokenShopBare.valid, true);
  assert.equal(tokenShopBare.normalizedUrl, 'https://token-shop.online/v1');

  const tokenShopV1 = validateExternalAiBaseUrl('https://token-shop.online/v1/');
  assert.equal(tokenShopV1.valid, true);
  assert.equal(tokenShopV1.normalizedUrl, 'https://token-shop.online/v1');

  const strippedEndpoint = validateExternalAiBaseUrl(
    'https://api.exemplo-ia.com/v1/chat/completions',
  );
  assert.equal(strippedEndpoint.valid, true);
  assert.equal(strippedEndpoint.normalizedUrl, 'https://api.exemplo-ia.com/v1');

  assert.equal(validateExternalAiBaseUrl('').valid, false);
  assert.equal(validateExternalAiBaseUrl('http://openrouter.ai/api/v1').valid, false);
  assert.equal(validateExternalAiBaseUrl('https://localhost/v1').valid, false);
  assert.equal(validateExternalAiBaseUrl('https://127.0.0.1/v1').valid, false);
  assert.equal(validateExternalAiBaseUrl('https://169.254.169.254/latest').valid, false);
  assert.equal(validateExternalAiBaseUrl('https://metadata.google.internal/v1').valid, false);
  assert.equal(validateExternalAiBaseUrl('https://user:pass@openrouter.ai/v1').valid, false);
  assert.equal(validateExternalAiBaseUrl('https://10.0.0.5/v1').valid, false);

  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('10.24.1.2'), true);
  assert.equal(isPrivateOrReservedIp('172.16.0.1'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.50'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
  assert.equal(isPrivateOrReservedIp('104.18.2.10'), false);
});

test('normalizeFetchedModels, resolveKiroRoute, and proactive greeting helpers behave deterministically', () => {
  const models = normalizeFetchedModels(
    ['gpt-4.1', 'anthropic/claude-sonnet-4', 'deepseek/deepseek-r1', 'gpt-4.1'],
    [{ id: 'meu-modelo-custom', label: 'Meu Modelo', isCustom: true }],
  );
  assert.equal(models.length, 4);
  assert.equal(models[0].family, 'Claude');
  assert.equal(models[1].family, 'ChatGPT');
  assert.equal(inferModelFamily('claude-3.7-sonnet'), 'Claude');
  assert.equal(inferDirectProviderForModel('gpt-4o'), 'openai');
  assert.equal(inferDirectProviderForModel('nvidia/nemotron-3.5-super-vl-120b-a12b'), 'nvidia');
  assert.equal(inferDirectProviderForModel('google/gemini-2.5-pro'), 'gemini');

  const techRoute = resolveKiroRoute('Preciso refatorar uma API TypeScript com SQL', {
    routingMode: 'auto',
    manualModel: 'claude-3.5-sonnet',
    codeModel: KIRO_DEFAULT_CODE_MODEL,
    generalModel: KIRO_DEFAULT_GENERAL_MODEL,
  });
  assert.equal(techRoute.routeCategory, 'code');
  assert.equal(techRoute.model, KIRO_DEFAULT_CODE_MODEL);

  const generalRoute = resolveKiroRoute('Me dê ideias para organizar minha semana', {
    routingMode: 'auto',
    manualModel: 'claude-3.5-sonnet',
    codeModel: KIRO_DEFAULT_CODE_MODEL,
    generalModel: KIRO_DEFAULT_GENERAL_MODEL,
  });
  assert.equal(generalRoute.routeCategory, 'general');
  assert.equal(generalRoute.model, KIRO_DEFAULT_GENERAL_MODEL);

  const manualRoute = resolveKiroRoute('Me dê ideias para organizar minha semana', {
    routingMode: 'manual',
    manualModel: 'claude-3.5-sonnet',
    codeModel: KIRO_DEFAULT_CODE_MODEL,
    generalModel: KIRO_DEFAULT_GENERAL_MODEL,
  });
  assert.equal(manualRoute.routeCategory, 'manual');
  assert.equal(manualRoute.model, 'claude-3.5-sonnet');

  assert.equal(resolveGreetingName('Philipeuna', 'philipeuna@gmail.com'), 'Philipe');
  assert.equal(resolveGreetingName('Philipeuna', 'philipeuna@gmail.com', 'Philipe Luquini'), 'Philipe Luquini');
  const greeting = buildProactiveGreeting('Philipe');
  assert.ok(greeting.startsWith('Olá, bom dia, seja bem-vindo, Philipe!'));
  assert.ok(greeting.includes('O que você gostaria de fazer'));

  assert.equal(
    getProviderDisplayLabel('custom', 'https://token-shop.online/v1'),
    'Token Shop',
  );
  assert.equal(
    getProviderDisplayLabel('custom', 'https://openrouter.ai/api/v1'),
    'URL Base',
  );
  assert.equal(getProviderDisplayLabel('kiro'), 'Kiro IA');

  const grouped = groupModelsByFamily(models);
  assert.equal(grouped[0].family, 'Claude');
  assert.equal(grouped[1].family, 'ChatGPT');
});

