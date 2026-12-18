import StaticAxios, {
	AxiosHeaders,
	CanceledError,
	type AxiosAdapter,
	type AxiosResponse
} from 'axios';
import { LRUCache } from 'lru-cache';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import axiosPlus, {
	clearCache,
	configure,
	getConfig,
	load,
	makeAxiosPlus,
	resetConfigure
} from '../src/lib/index.svelte.js';
import { flushSync } from 'svelte';

const mockResponse: AxiosResponse = {
	data: 'whatever',
	status: 200,
	statusText: 'OK',
	headers: new AxiosHeaders(),
	config: { headers: new AxiosHeaders() }
};

function createMockAxios() {
	const adapter = vi.fn<AxiosAdapter>(async (config) => ({
		...mockResponse,
		config
	}));
	return {
		axios: StaticAxios.create({ adapter }),
		adapter
	};
}

const defaultConfig = {
	axios: StaticAxios,
	cache: new LRUCache({ max: 500, ttl: 1000 * 60 }),
	defaultOptions: {
		manual: false,
		useCache: true,
		autoCancel: true,
		cacheUnsafeMethods: false
	},
	defaultLoadOptions: { useCache: true, cacheUnsafeMethods: false }
};

let testConfig = {
	axios: createMockAxios().axios,
	cache: new LRUCache({ max: 5, ttl: 1000 * 60 }),
	defaultOptions: {
		manual: true,
		useCache: false,
		autoCancel: false,
		cacheUnsafeMethods: false
	},
	defaultLoadOptions: { useCache: false, cacheUnsafeMethods: false }
};

beforeEach(() => {
	resetConfigure();
	testConfig = {
		axios: createMockAxios().axios,
		cache: new LRUCache({ max: 5, ttl: 1000 * 60 }),
		defaultOptions: {
			manual: true,
			useCache: false,
			autoCancel: false,
			cacheUnsafeMethods: false
		},
		defaultLoadOptions: { useCache: false, cacheUnsafeMethods: false }
	};
});

describe('makeAxiosPlus', () => {
	it('should be a function', () => {
		expect(makeAxiosPlus).toBeInstanceOf(Function);
	});

	it('should not throw', () => {
		expect(makeAxiosPlus).not.toThrow();
	});

	it('should accept own axios instance', () => {
		const mockAxios = createMockAxios();

		const axiosPlusTest = makeAxiosPlus({ axios: mockAxios.axios });

		const config = axiosPlusTest.getConfig();

		expect(config.axios).toEqual(mockAxios.axios);
	});

	it('should accept own lru cache instance', () => {
		const testCache = new LRUCache({ max: 500, ttl: 1000 * 60 });

		const axiosPlusTest = makeAxiosPlus({ cache: testCache });

		const config = axiosPlusTest.getConfig();

		expect(config.cache).toEqual(testCache);
	});

	it('should accept default options', () => {
		const defaultOptions = {
			manual: true,
			useCache: false,
			autoCancel: false,
			cacheUnsafeMethods: false
		};

		const axiosPlusTest = makeAxiosPlus({
			defaultOptions: defaultOptions
		});

		const config = axiosPlusTest.getConfig();

		expect(config.defaultOptions).toEqual(defaultOptions);
	});

	it('should accept default load options', () => {
		const defaultLoadOptions = { useCache: false, cacheUnsafeMethods: false };

		const axiosPlusTest = makeAxiosPlus({
			defaultLoadOptions: defaultLoadOptions
		});

		const config = axiosPlusTest.getConfig();

		expect(config.defaultLoadOptions).toEqual(defaultLoadOptions);
	});
});

describe('configure', () => {
	it('should be a function', () => {
		expect(configure).toBeInstanceOf(Function);
	});

	it('should not throw', () => {
		expect(configure).not.toThrow();
	});

	it('should overwrite the config', () => {
		configure(defaultConfig);

		expect(getConfig()).toEqual(defaultConfig);

		configure(testConfig);

		expect(getConfig()).toEqual(testConfig);
	});
});

describe('resetConfigure', () => {
	it('should be a function', () => {
		expect(resetConfigure).toBeInstanceOf(Function);
	});

	it('should not throw', () => {
		expect(resetConfigure).not.toThrow();
	});

	it('should reset the config', () => {
		configure(testConfig);

		expect(getConfig()).toEqual(testConfig);

		resetConfigure();

		const config = getConfig();

		expect(config.axios).not.toEqual(testConfig.axios);
		expect(config.cache).not.toEqual(testConfig.cache);
		expect(config.defaultOptions).toEqual(defaultConfig.defaultOptions);
		expect(config.defaultLoadOptions).toEqual(defaultConfig.defaultLoadOptions);
	});
});

describe('clearCache', () => {
	it('should be a function', () => {
		expect(clearCache).toBeInstanceOf(Function);
	});

	it('should not throw', () => {
		expect(clearCache).not.toThrow();
	});

	it('should clear cache', async () => {
		const testCache = new LRUCache({ max: 5, ttl: 1000 * 60 });

		expect(testCache.size).toEqual(0);

		configure({ axios: testConfig.axios, cache: testCache });

		await load('test');

		expect(testCache.size).toEqual(1);

		clearCache();

		expect(testCache.size).toEqual(0);
	});
});

describe('getConfig', () => {
	it('should be a function', () => {
		expect(getConfig).toBeInstanceOf(Function);
	});

	it('should not throw', () => {
		expect(getConfig).not.toThrow();
	});

	it('should return correct config', () => {
		configure(testConfig);

		const config = getConfig();

		expect(config).toEqual(testConfig);
	});
});

describe('load', () => {
	it('should be a function', () => {
		expect(load).toBeInstanceOf(Function);
	});

	it('should not throw', () => {
		expect(load).not.toThrow();
	});

	it('should disable caching by default on the server while allowing explicit opt-in', async () => {
		vi.stubGlobal('window', undefined);
		try {
			const mockAxios = createMockAxios();
			const serverInstance = makeAxiosPlus({ axios: mockAxios.axios });

			expect(serverInstance.getConfig().defaultOptions.useCache).toBe(false);
			expect(serverInstance.getConfig().defaultLoadOptions.useCache).toBe(false);

			await serverInstance.load('test');
			await serverInstance.load('test');

			expect(mockAxios.adapter).toHaveBeenCalledTimes(2);

			const cachedAxios = createMockAxios();
			const cachedInstance = makeAxiosPlus({
				axios: cachedAxios.axios,
				defaultLoadOptions: { useCache: true }
			});

			await cachedInstance.load('test');
			await cachedInstance.load('test');

			expect(cachedAxios.adapter).toHaveBeenCalledTimes(1);
		} finally {
			vi.unstubAllGlobals();
		}
	});

	describe('cache enabled', () => {
		it('should return cached data', async () => {
			const mockAxios = createMockAxios();
			configure({ axios: mockAxios.axios });

			const first = await load('test');
			const second = await load('test');

			expect(mockAxios.adapter).toHaveBeenCalledTimes(1);
			expect(first.data).toBe('whatever');
			expect(second.data).toBe('whatever');
		});

		it('should not return cached data after expiration', async () => {
			const mockAxios = createMockAxios();
			configure({
				axios: mockAxios.axios,
				cache: new LRUCache({ max: 5, ttl: 50 })
			});

			await load('test');
			await new Promise((r) => setTimeout(r, 55));
			await load('test');

			expect(mockAxios.adapter).toHaveBeenCalledTimes(2);
		});

		it('should distinguish URLSearchParams values in cache keys', async () => {
			const mockAxios = createMockAxios();
			const instance = makeAxiosPlus({ axios: mockAxios.axios });

			await instance.load({ url: 'test', params: new URLSearchParams({ id: '1' }) });
			await instance.load({ url: 'test', params: new URLSearchParams({ id: '2' }) });
			await instance.load({ url: 'test', params: new URLSearchParams({ id: '1' }) });

			expect(mockAxios.adapter).toHaveBeenCalledTimes(2);
		});

		it('should include Axios defaults in cache keys', async () => {
			const mockAxios = createMockAxios();
			const instance = makeAxiosPlus({ axios: mockAxios.axios });

			mockAxios.axios.defaults.baseURL = 'https://one.example';
			await instance.load('/items');
			mockAxios.axios.defaults.baseURL = 'https://two.example';
			await instance.load('/items');

			expect(mockAxios.adapter).toHaveBeenCalledTimes(2);
		});

		it('should cache GET requests with and without request bodies', async () => {
			const mockAxios = createMockAxios();
			const instance = makeAxiosPlus({ axios: mockAxios.axios });

			await instance.load({ url: 'test', method: 'get' });
			await instance.load({ url: 'test', method: 'get' });
			await instance.load({ url: 'test', method: 'get', data: { id: 1 } });
			await instance.load({ url: 'test', method: 'get', data: { id: 2 } });
			await instance.load({ url: 'test', method: 'get', data: { id: 1 } });

			expect(mockAxios.adapter).toHaveBeenCalledTimes(3);
		});

		it('should cache unsafe methods only when explicitly enabled', async () => {
			const mockAxios = createMockAxios();
			const instance = makeAxiosPlus({ axios: mockAxios.axios });

			await instance.load({ url: 'test', method: 'post', data: { id: 1 } });
			await instance.load({ url: 'test', method: 'post', data: { id: 1 } });

			expect(mockAxios.adapter).toHaveBeenCalledTimes(2);

			const cachedAxios = createMockAxios();
			const cachedInstance = makeAxiosPlus({
				axios: cachedAxios.axios,
				defaultLoadOptions: { useCache: true, cacheUnsafeMethods: true }
			});

			await cachedInstance.load({ url: 'test', method: 'post', data: { id: 1 } });
			await cachedInstance.load({ url: 'test', method: 'post', data: { id: 2 } });
			await cachedInstance.load({ url: 'test', method: 'post', data: { id: 1 } });
			await cachedInstance.load({
				url: 'test',
				method: 'post',
				data: new URLSearchParams({ id: '1' })
			});
			await cachedInstance.load({
				url: 'test',
				method: 'post',
				data: new URLSearchParams({ id: '2' })
			});
			await cachedInstance.load({
				url: 'test',
				method: 'post',
				data: new URLSearchParams({ id: '1' })
			});

			expect(cachedAxios.adapter).toHaveBeenCalledTimes(4);
		});
	});

	describe('cache disabled', () => {
		beforeEach(() => {
			configure({ cache: false });
		});

		it('should return data and response and no error', async () => {
			const mockAxios = createMockAxios();
			configure({ axios: mockAxios.axios });

			const { data, error, response } = await load('test');

			expect(data).toEqual('whatever');
			expect(error).toBeNull();
			expect(response).toBeDefined();
			expect(response).toHaveProperty('status');
			expect(response).toHaveProperty('data');
			expect(response).toHaveProperty('headers');
			expect(response).toHaveProperty('config');
		});

		it('should not cache data', async () => {
			const mockAxios = createMockAxios();
			configure({ axios: mockAxios.axios });

			await load('test');
			await load('test');

			expect(mockAxios.adapter).toHaveBeenCalledTimes(2);
		});

		it('should return error and no response and no data', async () => {
			const mockAxios = createMockAxios();
			mockAxios.adapter.mockRejectedValueOnce({
				isAxiosError: true,
				response: {
					status: 404,
					statusText: 'Not Found',
					data: { message: 'Resource not found' }
				},
				message: 'Request failed with status code 404'
			});
			configure({ axios: mockAxios.axios });

			const { data, error, response } = await load('test');

			expect(data).toBeUndefined();
			expect(error).toBeDefined();
			expect(error).toHaveProperty('isAxiosError');
			expect(error).toHaveProperty('response');
			expect(error).toHaveProperty('response.status');
			expect(error).toHaveProperty('response.statusText');
			expect(error).toHaveProperty('response.data');
			expect(response).toBeUndefined();
		});
	});
});

describe('axiosPlus', () => {
	beforeEach(() => {
		configure({
			axios: createMockAxios().axios,
			cache: false
		});
	});

	it('should be a function', () => {
		expect(axiosPlus).toBeInstanceOf(Function);
	});

	it('should not throw', () => {
		const cleanup = $effect.root(() => {
			expect(axiosPlus).not.toThrow();
		});
		cleanup();
	});

	it('should return expected data after init', () => {
		const cleanup = $effect.root(() => {
			const { req, refetch, cancel, reset } = axiosPlus('test', {
				manual: true
			});

			flushSync();

			expect(req.loading).toBeTypeOf('boolean');
			expect(req.data).toBeUndefined();
			expect(req.error).toBeNull();
			expect(req.response).toBeUndefined();
			expect(refetch).toBeInstanceOf(Function);
			expect(cancel).toBeInstanceOf(Function);
			expect(reset).toBeInstanceOf(Function);
		});
		cleanup();
	});

	it('should update state on refetch and reset it', async () => {
		const instance = makeAxiosPlus({ axios: createMockAxios().axios, cache: false });
		let result: ReturnType<typeof axiosPlus> | undefined;

		const cleanup = $effect.root(() => {
			result = instance('test', { manual: true });
			flushSync();
		});

		await result!.refetch();

		expect(result!.req.data).toBe('whatever');
		expect(result!.req.error).toBeNull();
		expect(result!.req.response).toBeDefined();

		result!.reset();

		expect(result!.req.data).toBeUndefined();
		expect(result!.req.error).toBeNull();
		expect(result!.req.response).toBeUndefined();
		expect(result!.req.loading).toBe(false);
		cleanup();
	});

	it('should stop loading when a request is cancelled', async () => {
		const adapter = vi.fn<AxiosAdapter>(
			(config) =>
				new Promise<AxiosResponse>((_resolve, reject) => {
					config.signal?.addEventListener?.('abort', () => reject(new CanceledError()), {
						once: true
					});
				})
		);
		const instance = makeAxiosPlus({
			axios: StaticAxios.create({ adapter }),
			cache: false
		});
		let result: ReturnType<typeof axiosPlus> | undefined;

		const cleanup = $effect.root(() => {
			result = instance('test', { manual: true });
			flushSync();
		});

		const pending = result!.refetch();
		await vi.waitFor(() => expect(adapter).toHaveBeenCalledOnce());
		result!.cancel();

		await expect(pending).rejects.toBeInstanceOf(CanceledError);
		await vi.waitFor(() => expect(result!.req.loading).toBe(false));
		expect(result!.req.error).toBeNull();
		cleanup();
	});

	it('should not cache refetch responses when refetch caching is disabled', async () => {
		const mockAxios = createMockAxios();
		const instance = makeAxiosPlus({ axios: mockAxios.axios });
		let result: ReturnType<typeof axiosPlus> | undefined;

		const cleanup = $effect.root(() => {
			result = instance('test', { manual: true });
			flushSync();
		});

		await result!.refetch();
		await instance.load('test');

		expect(mockAxios.adapter).toHaveBeenCalledTimes(2);
		cleanup();
	});
});
