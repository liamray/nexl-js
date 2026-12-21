function invalid(query, token, message) {
	throw 'Invalid jq query at position ' + token.pos + ' in [' + query + ']: ' + message;
}

function tokenize(query) {
	var tokens = [];
	var pos = 0;

	while (pos < query.length) {
		var current = query.charAt(pos);
		if (/\s/.test(current)) {
			pos++;
			continue;
		}

		var start = pos;
		var pair = query.substr(pos, 2);
		if (pair === '==' || pair === '!=' || pair === '<=' || pair === '>=') {
			tokens.push({type: 'operator', value: pair, pos: pos});
			pos += 2;
			continue;
		}

		if (current === '"') {
			pos++;
			var escaped = false;
			while (pos < query.length) {
				var stringChar = query.charAt(pos++);
				if (stringChar === '"' && !escaped) {
					break;
				}
				if (stringChar === '\\' && !escaped) {
					escaped = true;
				} else {
					escaped = false;
				}
			}
			if (query.charAt(pos - 1) !== '"') {
				invalid(query, {pos: start}, 'unterminated string');
			}
			try {
				tokens.push({type: 'string', value: JSON.parse(query.substring(start, pos)), pos: start});
			} catch (e) {
				invalid(query, {pos: start}, 'invalid string');
			}
			continue;
		}

		var number = query.substring(pos).match(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/);
		if (number) {
			tokens.push({type: 'number', value: Number(number[0]), pos: pos});
			pos += number[0].length;
			continue;
		}

		var identifier = query.substring(pos).match(/^[A-Za-z_][A-Za-z0-9_]*/);
		if (identifier) {
			var word = identifier[0];
			var type = word === 'and' || word === 'or' ? 'operator' : 'identifier';
			tokens.push({type: type, value: word, pos: pos});
			pos += word.length;
			continue;
		}

		if ('.[](){}:,|+-*/<>!'.indexOf(current) >= 0) {
			tokens.push({type: 'symbol', value: current, pos: pos});
			pos++;
			continue;
		}

		invalid(query, {pos: pos}, 'unexpected character [' + current + ']');
	}

	tokens.push({type: 'end', value: '', pos: query.length});
	return tokens;
}

function Parser(query) {
	this.query = query;
	this.tokens = tokenize(query);
	this.pos = 0;
}

Parser.prototype.current = function () {
	return this.tokens[this.pos];
};

Parser.prototype.take = function (value) {
	if (this.current().value === value) {
		return this.tokens[this.pos++];
	}
	return null;
};

Parser.prototype.expect = function (value) {
	var token = this.take(value);
	if (!token) {
		invalid(this.query, this.current(), 'expected [' + value + ']');
	}
	return token;
};

Parser.prototype.parse = function () {
	var result = this.parseComma();
	if (this.current().type !== 'end') {
		invalid(this.query, this.current(), 'unexpected token [' + this.current().value + ']');
	}
	return result;
};

Parser.prototype.parseComma = function () {
	var filters = [this.parsePipe()];
	while (this.take(',')) {
		filters.push(this.parsePipe());
	}
	return filters.length === 1 ? filters[0] : {type: 'comma', filters: filters};
};

Parser.prototype.parsePipe = function () {
	var filters = [this.parseOr()];
	while (this.take('|')) {
		filters.push(this.parseOr());
	}
	return filters.length === 1 ? filters[0] : {type: 'pipe', filters: filters};
};

Parser.prototype.parseOr = function () {
	var left = this.parseAnd();
	while (this.take('or')) {
		left = {type: 'binary', operator: 'or', left: left, right: this.parseAnd()};
	}
	return left;
};

Parser.prototype.parseAnd = function () {
	var left = this.parseCompare();
	while (this.take('and')) {
		left = {type: 'binary', operator: 'and', left: left, right: this.parseCompare()};
	}
	return left;
};

Parser.prototype.parseCompare = function () {
	var left = this.parseAdditive();
	while (['==', '!=', '<', '<=', '>', '>='].indexOf(this.current().value) >= 0) {
		var operator = this.tokens[this.pos++].value;
		left = {type: 'binary', operator: operator, left: left, right: this.parseAdditive()};
	}
	return left;
};

Parser.prototype.parseAdditive = function () {
	var left = this.parseMultiplicative();
	while (this.current().value === '+' || this.current().value === '-') {
		var operator = this.tokens[this.pos++].value;
		left = {type: 'binary', operator: operator, left: left, right: this.parseMultiplicative()};
	}
	return left;
};

Parser.prototype.parseMultiplicative = function () {
	var left = this.parseUnary();
	while (this.current().value === '*' || this.current().value === '/') {
		var operator = this.tokens[this.pos++].value;
		left = {type: 'binary', operator: operator, left: left, right: this.parseUnary()};
	}
	return left;
};

Parser.prototype.parseUnary = function () {
	if (this.take('not') || this.take('!')) {
		return {type: 'not', filter: this.parseUnary()};
	}
	return this.parsePrimary();
};

Parser.prototype.parsePath = function () {
	this.expect('.');
	var segments = [];

	if (this.current().type === 'identifier' || this.current().type === 'string') {
		segments.push({type: 'field', value: this.current().value});
		this.pos++;
	}

	while (true) {
		if (this.take('.')) {
			var field = this.current();
			if (field.type !== 'identifier' && field.type !== 'string') {
				invalid(this.query, field, 'expected a field name after [.]');
			}
			this.pos++;
			segments.push({type: 'field', value: field.value});
			continue;
		}

		if (this.take('[')) {
			if (this.take(']')) {
				segments.push({type: 'iterate'});
				continue;
			}

			var index = this.current();
			if (index.type !== 'number' && index.type !== 'string') {
				invalid(this.query, index, 'array indexes must be numbers or strings');
			}
			this.pos++;
			this.expect(']');
			segments.push({type: 'index', value: index.value});
			continue;
		}

		break;
	}

	return segments.length ? {type: 'path', segments: segments} : {type: 'identity'};
};

Parser.prototype.parseArray = function () {
	this.expect('[');
	if (this.take(']')) {
		return {type: 'array', filter: null};
	}
	var filter = this.parseComma();
	this.expect(']');
	return {type: 'array', filter: filter};
};

Parser.prototype.parseObject = function () {
	this.expect('{');
	var fields = [];
	if (this.take('}')) {
		return {type: 'object', fields: fields};
	}

	do {
		var key = this.current();
		if (key.type !== 'identifier' && key.type !== 'string') {
			invalid(this.query, key, 'object keys must be identifiers or strings');
		}
		this.pos++;
		var value = this.take(':') ? this.parseOr() : {type: 'path', segments: [{type: 'field', value: key.value}]};
		fields.push({key: key.value, filter: value});
	} while (this.take(','));

	this.expect('}');
	return {type: 'object', fields: fields};
};

Parser.prototype.parseCall = function (name) {
	var args = [];

	if (this.take('(')) {
		if (!this.take(')')) {
			args.push(this.parseComma());
			this.expect(')');
		}
	}

	var filterFunctions = ['map', 'select', 'has', 'first', 'last'];
	var valueFunctions = ['length', 'keys', 'values', 'type', 'sort', 'unique', 'add', 'tostring', 'tonumber'];
	if (filterFunctions.indexOf(name) < 0 && valueFunctions.indexOf(name) < 0 && name !== 'empty') {
		invalid(this.query, this.tokens[this.pos - 1], 'unsupported filter [' + name + ']');
	}
	if (filterFunctions.indexOf(name) >= 0 && args.length !== 1) {
		invalid(this.query, this.tokens[this.pos - 1], '[' + name + '] requires one argument');
	}
	if (valueFunctions.indexOf(name) >= 0 && args.length !== 0) {
		invalid(this.query, this.tokens[this.pos - 1], '[' + name + '] does not take arguments');
	}
	if (name === 'empty' && args.length !== 0) {
		invalid(this.query, this.tokens[this.pos - 1], '[empty] does not take arguments');
	}

	return {type: 'call', name: name, args: args};
};

Parser.prototype.parsePrimary = function () {
	var token = this.current();

	if (token.value === '.') {
		return this.parsePath();
	}
	if (token.value === '[') {
		return this.parseArray();
	}
	if (token.value === '{') {
		return this.parseObject();
	}
	if (this.take('(')) {
		var nested = this.parseComma();
		this.expect(')');
		return nested;
	}
	if (token.type === 'string' || token.type === 'number') {
		this.pos++;
		return {type: 'literal', value: token.value};
	}
	if (token.type === 'identifier') {
		this.pos++;
		if (token.value === 'null') {
			return {type: 'literal', value: null};
		}
		if (token.value === 'true' || token.value === 'false') {
			return {type: 'literal', value: token.value === 'true'};
		}
		return this.parseCall(token.value);
	}

	invalid(this.query, token, 'expected a filter');
};

function isObject(value) {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function own(object, key) {
	return Object.prototype.hasOwnProperty.call(object, key);
}

function jqType(value) {
	if (value === null) {
		return 'null';
	}
	if (Array.isArray(value)) {
		return 'array';
	}
	if (isObject(value)) {
		return 'object';
	}
	return typeof value;
}

function jqTruthy(value) {
	return value !== null && value !== false;
}

function compareValues(left, right) {
	var order = ['null', 'boolean', 'number', 'string', 'array', 'object'];
	var leftType = jqType(left);
	var rightType = jqType(right);
	if (leftType !== rightType) {
		return order.indexOf(leftType) - order.indexOf(rightType);
	}
	if (leftType === 'null') {
		return 0;
	}
	if (leftType === 'boolean' || leftType === 'number' || leftType === 'string') {
		return left < right ? -1 : (left > right ? 1 : 0);
	}
	if (leftType === 'array') {
		for (var i = 0; i < Math.min(left.length, right.length); i++) {
			var itemComparison = compareValues(left[i], right[i]);
			if (itemComparison !== 0) {
				return itemComparison;
			}
		}
		return left.length - right.length;
	}
	var leftKeys = Object.keys(left).sort();
	var rightKeys = Object.keys(right).sort();
	for (var keyIndex = 0; keyIndex < Math.min(leftKeys.length, rightKeys.length); keyIndex++) {
		var keyComparison = compareValues(leftKeys[keyIndex], rightKeys[keyIndex]);
		if (keyComparison !== 0) {
			return keyComparison;
		}
		var valueComparison = compareValues(left[leftKeys[keyIndex]], right[rightKeys[keyIndex]]);
		if (valueComparison !== 0) {
			return valueComparison;
		}
	}
	return leftKeys.length - rightKeys.length;
}

function jqAdd(left, right) {
	if (left === null) {
		return right;
	}
	if (right === null) {
		return left;
	}
	if (typeof left === 'number' && typeof right === 'number') {
		return left + right;
	}
	if (typeof left === 'string' && typeof right === 'string') {
		return left + right;
	}
	if (Array.isArray(left) && Array.isArray(right)) {
		return left.concat(right);
	}
	if (isObject(left) && isObject(right)) {
		var result = {};
		Object.keys(left).forEach(function (key) {
			Object.defineProperty(result, key, {value: left[key], enumerable: true, configurable: true, writable: true});
		});
		Object.keys(right).forEach(function (key) {
			Object.defineProperty(result, key, {value: right[key], enumerable: true, configurable: true, writable: true});
		});
		return result;
	}
	throw 'Cannot add [' + jqType(left) + '] and [' + jqType(right) + '] values';
}

function combineObject(fields, index, input, current) {
	if (index >= fields.length) {
		return [current];
	}
	var field = fields[index];
	var values = evaluate(field.filter, [input]);
	var results = [];
	values.forEach(function (value) {
		var next = {};
		Object.keys(current).forEach(function (key) {
			Object.defineProperty(next, key, {value: current[key], enumerable: true, configurable: true, writable: true});
		});
		Object.defineProperty(next, field.key, {value: value, enumerable: true, configurable: true, writable: true});
		results = results.concat(combineObject(fields, index + 1, input, next));
	});
	return results;
}

function evaluateCall(node, inputs) {
	var output = [];
	inputs.forEach(function (input) {
		if (node.name === 'empty') {
			return;
		}

		if (node.name === 'map') {
			if (!Array.isArray(input)) {
				throw '[map] requires an array input';
			}
			var mapped = [];
			input.forEach(function (item) {
				mapped = mapped.concat(evaluate(node.args[0], [item]));
			});
			output.push(mapped);
			return;
		}

		if (node.name === 'select') {
			evaluate(node.args[0], [input]).forEach(function (value) {
				if (jqTruthy(value)) {
					output.push(input);
				}
			});
			return;
		}

		if (node.name === 'has') {
			var key = evaluate(node.args[0], [input])[0];
			if (isObject(input)) {
				if (typeof key !== 'string') {
					throw '[has] object keys must be strings';
				}
				output.push(own(input, key));
			} else if (Array.isArray(input) && typeof key === 'number') {
				output.push(key >= 0 && key < input.length && Math.floor(key) === key);
			} else {
				throw '[has] requires an object and string key or an array and numeric index';
			}
			return;
		}

		if (node.name === 'first' || node.name === 'last') {
			var candidates = evaluate(node.args[0], [input]);
			if (candidates.length) {
				output.push(node.name === 'first' ? candidates[0] : candidates[candidates.length - 1]);
			}
			return;
		}

		switch (node.name) {
			case 'length':
				if (input === null) {
					output.push(0);
				} else if (Array.isArray(input) || typeof input === 'string') {
					output.push(input.length);
				} else if (typeof input === 'number') {
					output.push(Math.abs(input));
				} else if (isObject(input)) {
					output.push(Object.keys(input).length);
				} else {
					throw '[length] requires an array, object, string, number, or null';
				}
				break;
			case 'keys':
				if (Array.isArray(input)) {
					output.push(input.map(function (item, index) { return index; }));
				} else if (isObject(input)) {
					output.push(Object.keys(input).sort());
				} else {
					throw '[keys] requires an array or object';
				}
				break;
			case 'values':
				if (Array.isArray(input)) {
					output.push(input.slice());
				} else if (isObject(input)) {
					output.push(Object.keys(input).sort().map(function (key) { return input[key]; }));
				} else {
					throw '[values] requires an array or object';
				}
				break;
			case 'type':
				output.push(jqType(input));
				break;
			case 'sort':
				if (!Array.isArray(input)) {
					throw '[sort] requires an array';
				}
				output.push(input.slice().sort(compareValues));
				break;
			case 'unique':
				if (!Array.isArray(input)) {
					throw '[unique] requires an array';
				}
				var sorted = input.slice().sort(compareValues);
				output.push(sorted.filter(function (value, index) {
					return index === 0 || compareValues(value, sorted[index - 1]) !== 0;
				}));
				break;
			case 'add':
				if (!Array.isArray(input)) {
					throw '[add] requires an array';
				}
				output.push(input.reduce(function (sum, value) { return jqAdd(sum, value); }, null));
				break;
			case 'tostring':
				output.push(typeof input === 'string' ? input : JSON.stringify(input));
				break;
			case 'tonumber':
				if (typeof input === 'number') {
					output.push(input);
				} else if (typeof input === 'string' && input.trim() !== '' && isFinite(Number(input))) {
					output.push(Number(input));
				} else {
					throw '[tonumber] requires a numeric string or number';
				}
				break;
		}
	});
	return output;
}

function evaluateBinary(node, inputs) {
	var output = [];
	inputs.forEach(function (input) {
		var leftValues = evaluate(node.left, [input]);
		var rightValues = evaluate(node.right, [input]);
		leftValues.forEach(function (left) {
			rightValues.forEach(function (right) {
				switch (node.operator) {
					case '==':
						output.push(compareValues(left, right) === 0);
						break;
					case '!=':
						output.push(compareValues(left, right) !== 0);
						break;
					case '<':
						output.push(compareValues(left, right) < 0);
						break;
					case '<=':
						output.push(compareValues(left, right) <= 0);
						break;
					case '>':
						output.push(compareValues(left, right) > 0);
						break;
					case '>=':
						output.push(compareValues(left, right) >= 0);
						break;
					case 'and':
						output.push(jqTruthy(left) && jqTruthy(right));
						break;
					case 'or':
						output.push(jqTruthy(left) || jqTruthy(right));
						break;
					case '+':
						output.push(jqAdd(left, right));
						break;
					case '-':
						if (typeof left === 'number' && typeof right === 'number') {
							output.push(left - right);
						} else if (Array.isArray(left) && Array.isArray(right)) {
							output.push(left.filter(function (item) {
								return !right.some(function (removed) { return compareValues(item, removed) === 0; });
							}));
						} else {
							throw 'Cannot subtract [' + jqType(right) + '] from [' + jqType(left) + ']';
						}
						break;
					case '*':
						if (typeof left !== 'number' || typeof right !== 'number') {
							throw '[*] currently supports numbers only';
						}
						output.push(left * right);
						break;
					case '/':
						if (typeof left !== 'number' || typeof right !== 'number' || right === 0) {
							throw '[/] requires numbers and a non-zero divisor';
						}
						output.push(left / right);
						break;
				}
			});
		});
	});
	return output;
}

function evaluatePath(node, inputs) {
	var current = inputs;
	node.segments.forEach(function (segment) {
		var next = [];
		current.forEach(function (value) {
			if (segment.type === 'field') {
				if (value === null) {
					next.push(null);
				} else if (isObject(value)) {
					next.push(own(value, segment.value) ? value[segment.value] : null);
				} else {
					throw 'Cannot index [' + jqType(value) + '] with a field name';
				}
				return;
			}

			if (segment.type === 'index') {
				if (Array.isArray(value) && typeof segment.value === 'number') {
					var arrayIndex = segment.value < 0 ? value.length + segment.value : segment.value;
					next.push(arrayIndex >= 0 && arrayIndex < value.length && Math.floor(arrayIndex) === arrayIndex ? value[arrayIndex] : null);
				} else if (typeof value === 'string' && typeof segment.value === 'number') {
					var stringIndex = segment.value < 0 ? value.length + segment.value : segment.value;
					next.push(stringIndex >= 0 && stringIndex < value.length ? value.charAt(stringIndex) : null);
				} else if (isObject(value) && typeof segment.value === 'string') {
					next.push(own(value, segment.value) ? value[segment.value] : null);
				} else if (value === null) {
					next.push(null);
				} else {
					throw 'Cannot index [' + jqType(value) + '] with [' + typeof segment.value + ']';
				}
				return;
			}

			if (Array.isArray(value)) {
				next = next.concat(value);
			} else if (isObject(value)) {
				Object.keys(value).forEach(function (key) { next.push(value[key]); });
			} else {
				throw 'Cannot iterate over [' + jqType(value) + ']';
			}
		});
		current = next;
	});
	return current;
}

function evaluate(node, inputs) {
	switch (node.type) {
		case 'identity':
			return inputs.slice();
		case 'literal':
			return inputs.map(function () { return node.value; });
		case 'path':
			return evaluatePath(node, inputs);
		case 'comma':
			return node.filters.reduce(function (result, filter) {
				return result.concat(evaluate(filter, inputs));
			}, []);
		case 'pipe':
			return node.filters.reduce(function (result, filter, index) {
				return index === 0 ? evaluate(filter, inputs) : evaluate(filter, result);
			}, []);
		case 'array':
			return inputs.map(function (input) {
				return node.filter ? evaluate(node.filter, [input]) : [];
			});
		case 'object':
			return inputs.reduce(function (result, input) {
				return result.concat(combineObject(node.fields, 0, input, {}));
			}, []);
		case 'call':
			return evaluateCall(node, inputs);
		case 'binary':
			return evaluateBinary(node, inputs);
		case 'not':
			return evaluate(node.filter, inputs).map(function (value) { return !jqTruthy(value); });
		default:
			throw 'Unsupported jq filter node [' + node.type + ']';
	}
}

function run(query, input) {
	if (typeof query !== 'string') {
		throw '[query] must be a string';
	}
	return evaluate(new Parser(query).parse(), [input]);
}

module.exports.run = run;
