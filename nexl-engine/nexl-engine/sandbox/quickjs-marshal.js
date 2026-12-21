/**************************************************************************************
 quickjs-marshal

 Graph preserving value marshalling between the Node.js host and the QuickJS sandbox.

 Values are encoded to plain JSON-able structures. Primitives are kept as is, everything
 else is a tagged array:
 ['u']                  undefined
 ['n', 'NaN']           NaN, Infinity, -Infinity, -0
 ['f', origin, id]      function ( origin is 'h' for host and 'v' for VM )
 ['@', index]           reference to an entry in the nodes table ( objects, arrays, dates... )

 Shared references and cycles are preserved. Prototypes, non enumerable properties and
 symbols are not transferred.
 **************************************************************************************/

// This function is self contained on purpose : its source is also evaluated inside QuickJS,
// so it must not use any variable from the outer scope
function createMarshaller(hooks) {
	function encode(root) {
		var nodes = [];
		var seen = new Map();

		function encodeNode(value, index) {
			var tag = Object.prototype.toString.call(value);

			if (Array.isArray(value)) {
				var items = [];
				nodes[index] = ['a', items];
				for (var i = 0; i < value.length; i++) {
					items.push(encodeValue(value[i]));
				}
				return;
			}

			if (tag === '[object Date]') {
				nodes[index] = ['d', encodeValue(value.getTime())];
				return;
			}

			if (tag === '[object RegExp]') {
				nodes[index] = ['r', value.source, value.flags];
				return;
			}

			if (tag === '[object Error]') {
				nodes[index] = ['e', String(value.name), String(value.message)];
				return;
			}

			var entries = [];
			nodes[index] = ['o', entries];
			var keys = Object.keys(value);
			for (var j = 0; j < keys.length; j++) {
				entries.push([keys[j], encodeValue(value[keys[j]])]);
			}
		}

		function encodeValue(value) {
			switch (typeof value) {
				case 'undefined':
				case 'symbol':
					return ['u'];
				case 'boolean':
				case 'string':
					return value;
				case 'bigint':
					return String(value);
				case 'number':
					if (isFinite(value) && !(value === 0 && 1 / value < 0)) {
						return value;
					}
					return ['n', value === 0 ? '-0' : String(value)];
				case 'function':
					var fnRef = hooks.describeFn(value);
					return ['f', fnRef[0], fnRef[1]];
			}

			if (value === null) {
				return null;
			}

			var index = seen.get(value);
			if (index === undefined) {
				index = nodes.length;
				seen.set(value, index);
				nodes.push(null);
				encodeNode(value, index);
			}
			return ['@', index];
		}

		var rootRef = encodeValue(root);
		return {r: rootRef, n: nodes};
	}

	function decode(data) {
		var nodes = data.n;
		var objects = new Array(nodes.length);

		function decodeValue(ref) {
			if (ref === null || typeof ref !== 'object') {
				return ref;
			}

			switch (ref[0]) {
				case 'u':
					return undefined;
				case 'n':
					return Number(ref[1]);
				case 'f':
					return hooks.resolveFn(ref[1], ref[2]);
				case '@':
					return objects[ref[1]];
			}

			throw new Error('Unknown marshalled value tag [' + ref[0] + ']');
		}

		function setOwn(target, key, value) {
			// own __proto__ key must not change the prototype of the target
			Object.defineProperty(target, key, {value: value, writable: true, enumerable: true, configurable: true});
		}

		// first pass creates all objects so references ( including cycles ) can be resolved
		var i;
		for (i = 0; i < nodes.length; i++) {
			var node = nodes[i];
			switch (node[0]) {
				case 'a':
					objects[i] = [];
					break;
				case 'o':
					objects[i] = {};
					break;
				case 'd':
					objects[i] = new Date(decodeValue(node[1]));
					break;
				case 'r':
					objects[i] = new RegExp(node[1], node[2]);
					break;
				case 'e':
					objects[i] = new Error(node[2]);
					objects[i].name = node[1];
					break;
				default:
					throw new Error('Unknown marshalled node type [' + node[0] + ']');
			}
		}

		// second pass fills arrays and objects
		for (i = 0; i < nodes.length; i++) {
			var current = nodes[i];
			var j;
			if (current[0] === 'a') {
				for (j = 0; j < current[1].length; j++) {
					objects[i].push(decodeValue(current[1][j]));
				}
			} else if (current[0] === 'o') {
				for (j = 0; j < current[1].length; j++) {
					setOwn(objects[i], current[1][j][0], decodeValue(current[1][j][1]));
				}
			}
		}

		return decodeValue(data.r);
	}

	return {encode: encode, decode: decode};
}

module.exports.createMarshaller = createMarshaller;
