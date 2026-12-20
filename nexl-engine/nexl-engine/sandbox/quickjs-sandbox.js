/**************************************************************************************
 quickjs-sandbox

 Runs nexl JavaScript sources inside a QuickJS ( WebAssembly ) interpreter.

 The sandbox has no access to Node.js : the only way out is a single host bridge which can
 call functions that were explicitly handed over ( the nexl API and nexl system functions ).
 CPU time and memory are limited.

 How it works :
 - user source runs once inside QuickJS, its globals are exported to the host context
 - values are copied across the boundary, functions become proxies in both directions
 - functions defined in the source stay inside QuickJS and are called on demand

 Differences from the previous vm2 based sandbox :
 - objects are copies, they are not shared between the host and the sandbox
 - functions called from the host see the global variables of the sandbox, not the host context
 - prototypes ( class instances ), symbols and non enumerable properties are not transferred
 - syntax error messages come from QuickJS
 **************************************************************************************/

const quickjs = require('quickjs-emscripten');
const marshalModule = require('./quickjs-marshal');
let logger = require('../logger').logger();

const DEFAULT_LIMITS = {
	runTimeoutMs: 1000,
	callTimeoutMs: 1000,
	memoryBytes: 64 * 1024 * 1024,
	stackBytes: 1024 * 1024
};

let QuickJS = null;

// runs inside QuickJS. Gets a createMarshaller function and a host bridge function
function vmBootstrap(createMarshaller, hostCall) {
	var builtinNames = new Set(Object.getOwnPropertyNames(globalThis));
	var vmFns = [];
	var vmFnIds = new Map();
	var hostProxies = new Map();
	var proxyInfo = new Map();

	function hostProxy(id) {
		var proxy = hostProxies.get(id);
		if (proxy === undefined) {
			proxy = function () {
				var args = Array.prototype.slice.call(arguments);
				var reply = JSON.parse(hostCall(id, JSON.stringify(marshal.encode(args))));
				var value = marshal.decode(reply.d);
				if (reply.e) {
					throw value;
				}
				return value;
			};
			hostProxies.set(id, proxy);
			proxyInfo.set(proxy, id);
		}
		return proxy;
	}

	var marshal = createMarshaller({
		describeFn: function (fn) {
			if (proxyInfo.has(fn)) {
				return ['h', proxyInfo.get(fn)];
			}
			var id = vmFnIds.get(fn);
			if (id === undefined) {
				id = vmFns.length;
				vmFns.push(fn);
				vmFnIds.set(fn, id);
			}
			return ['v', id];
		},

		resolveFn: function (origin, id) {
			return origin === 'v' ? vmFns[id] : hostProxy(id);
		}
	});

	return {
		call: function (id, argsStr) {
			try {
				var args = marshal.decode(JSON.parse(argsStr));
				var result = vmFns[id].apply(globalThis, args);
				return JSON.stringify({e: 0, d: marshal.encode(result)});
			} catch (err) {
				return JSON.stringify({e: 1, d: marshal.encode(err)});
			}
		},

		setGlobal: function (name, dataStr) {
			globalThis[name] = marshal.decode(JSON.parse(dataStr));
		},

		exportGlobals: function () {
			var out = {};
			Object.getOwnPropertyNames(globalThis).forEach(function (key) {
				if (!builtinNames.has(key)) {
					out[key] = globalThis[key];
				}
			});
			return JSON.stringify(marshal.encode(out));
		}
	};
}

const PRELUDE = '(function () {\n' +
	'var hostCall = globalThis.__hostCall;\n' +
	'delete globalThis.__hostCall;\n' +
	'return (' + vmBootstrap.toString() + ')(' + marshalModule.createMarshaller.toString() + ', hostCall);\n' +
	'})()';

// resolves when the QuickJS WebAssembly module is loaded. Must be awaited once before the first usage
function init() {
	return quickjs.getQuickJS().then(function (module) {
		QuickJS = module;
	});
}

function isReady() {
	return QuickJS !== null;
}

function makeUserCodeError(err) {
	var message;
	if (err && typeof err === 'object') {
		if (err.name === 'InternalError' && err.message === 'interrupted') {
			message = 'Script execution timed out';
		} else {
			message = err.name + ': ' + err.message;
		}
	} else {
		message = String(err);
	}

	var error = new Error(message);
	error.isUserCodeError = true;
	return error;
}

function createSession(hostContext, sourceCode, limitsOverride) {
	if (QuickJS === null) {
		throw 'The QuickJS sandbox is not initialized. Wait for the nexlEngine.init() promise before nexlizing';
	}

	const limits = Object.assign({}, DEFAULT_LIMITS, limitsOverride);
	const frames = [];
	const handles = [];
	const hostFns = [];
	const hostFnIds = new Map();
	const vmProxies = new Map();
	const proxyInfo = new Map();
	let disposed = false;

	const runtime = QuickJS.newRuntime();
	runtime.setMemoryLimit(limits.memoryBytes);
	runtime.setMaxStackSize(limits.stackBytes);
	runtime.setInterruptHandler(function () {
		const now = Date.now();
		for (let i = 0; i < frames.length; i++) {
			if (now > frames[i].deadline) {
				return true;
			}
		}
		return false;
	});

	const vm = runtime.newContext();

	function dispose() {
		if (disposed) {
			return;
		}
		disposed = true;

		try {
			handles.forEach(function (handle) {
				handle.dispose();
			});
			vm.dispose();
			runtime.dispose();
		} catch (e) {
			logger.warn('Failed to dispose the QuickJS sandbox. Reason: [%s]', e);
		}
	}

	// executes a function handle inside QuickJS within a CPU time limit and returns its string result
	function invoke(fnHandle, args, timeoutMs) {
		if (disposed) {
			throw 'The JavaScript sandbox is already disposed. Functions from nexl sources cannot be called after the nexlize() is finished';
		}

		const frame = {deadline: Date.now() + timeoutMs};
		frames.push(frame);

		const argHandles = args.map(function (arg) {
			return typeof arg === 'number' ? vm.newNumber(arg) : vm.newString(arg);
		});

		try {
			const result = vm.callFunction.apply(vm, [fnHandle, vm.undefined].concat(argHandles));
			if (result.error) {
				const err = vm.dump(result.error);
				result.error.dispose();
				throw makeUserCodeError(err);
			}

			const out = vm.getString(result.value);
			result.value.dispose();
			return out;
		} finally {
			argHandles.forEach(function (handle) {
				handle.dispose();
			});
			frames.pop();
		}
	}

	let marshal;
	let callHandle;

	function vmProxy(id) {
		let proxy = vmProxies.get(id);
		if (proxy === undefined) {
			proxy = function () {
				const args = Array.prototype.slice.call(arguments);
				const reply = JSON.parse(invoke(callHandle, [id, JSON.stringify(marshal.encode(args))], limits.callTimeoutMs));
				const value = marshal.decode(reply.d);
				if (reply.e) {
					throw value;
				}
				return value;
			};
			vmProxies.set(id, proxy);
			proxyInfo.set(proxy, id);
		}
		return proxy;
	}

	marshal = marshalModule.createMarshaller({
		describeFn: function (fn) {
			if (proxyInfo.has(fn)) {
				return ['v', proxyInfo.get(fn)];
			}

			let id = hostFnIds.get(fn);
			if (id === undefined) {
				id = hostFns.length;
				hostFns.push(fn);
				hostFnIds.set(fn, id);
			}
			return ['h', id];
		},

		resolveFn: function (origin, id) {
			return origin === 'h' ? hostFns[id] : vmProxy(id);
		}
	});

	try {
		// the only bridge from the sandbox to the host
		const hostCallHandle = vm.newFunction('__hostCall', function (idHandle, argsHandle) {
			const id = vm.getNumber(idHandle);
			const argsStr = vm.getString(argsHandle);

			// time spent in the host must not be charged to the sandbox
			const startedAt = Date.now();
			let envelope;
			try {
				const value = hostFns[id].apply(undefined, marshal.decode(JSON.parse(argsStr)));
				envelope = {e: 0, d: marshal.encode(value)};
			} catch (err) {
				envelope = {e: 1, d: marshal.encode(err)};
			} finally {
				const spent = Date.now() - startedAt;
				frames.forEach(function (frame) {
					frame.deadline += spent;
				});
			}

			return vm.newString(JSON.stringify(envelope));
		});
		vm.setProp(vm.global, '__hostCall', hostCallHandle);
		hostCallHandle.dispose();

		const apiHandle = vm.unwrapResult(vm.evalCode(PRELUDE, 'nexl-sandbox-prelude.js'));
		handles.push(vm.getProp(apiHandle, 'call'));
		handles.push(vm.getProp(apiHandle, 'setGlobal'));
		handles.push(vm.getProp(apiHandle, 'exportGlobals'));
		apiHandle.dispose();
		callHandle = handles[0];
		const setGlobalHandle = handles[1];
		const exportGlobalsHandle = handles[2];

		// handing over the nexl API
		invoke(setGlobalHandle, ['nexl', JSON.stringify(marshal.encode(hostContext.nexl))], limits.callTimeoutMs);

		// running the user source
		const runFrame = {deadline: Date.now() + limits.runTimeoutMs};
		frames.push(runFrame);
		let runResult;
		try {
			runResult = vm.evalCode(sourceCode, 'nexl-source.js');
		} finally {
			frames.pop();
		}

		if (runResult.error) {
			const err = vm.dump(runResult.error);
			runResult.error.dispose();
			throw makeUserCodeError(err);
		}
		runResult.value.dispose();

		// exporting globals defined by the user source to the host context
		const exported = marshal.decode(JSON.parse(invoke(exportGlobalsHandle, [], limits.callTimeoutMs)));
		Object.keys(exported).forEach(function (key) {
			hostContext[key] = exported[key];
		});
	} catch (e) {
		dispose();
		throw e;
	}

	return {context: hostContext, dispose: dispose};
}

function reloadLoggerInstance() {
	logger = require('../logger').logger();
}

module.exports.init = init;
module.exports.isReady = isReady;
module.exports.createSession = createSession;
module.exports.reloadLoggerInstance = reloadLoggerInstance;
