// Independent numeric check of HyperTrig's display formulas. No numerical
// generalized-triangle solver is called: this reads the displayed TeX as
// arithmetic and evaluates it with ordinary JavaScript Math functions.
function argument(source, at) {
  if (at >= source.length) return null;
  if (source[at] !== '{') throw Error(`Expected a braced argument at ${at}: ${source}`);
  let depth = 1;
  for (let i = at + 1; i < source.length; i++) {
    if (source[i] === '{') depth++;
    if (source[i] === '}') depth--;
    if (depth === 0) return { text: source.slice(at + 1, i), end: i + 1 };
  }
  throw Error(`Unclosed argument: ${source}`);
}
function functionArgument(source, at) {
  let power = null;
  const caret = /^\^\{/.exec(source.slice(at));
  if (caret) {
    const exponent = argument(source, at + 1);
    power = exponent.text;
    at = exponent.end;
  }
  if (source.startsWith('\\left', at)) {
    let depth = 0,
      end = at;
    while (end < source.length) {
      if (source.startsWith('\\left', end)) {
        depth++;
        end += 5;
      } else if (source.startsWith('\\right', end)) {
        depth--;
        end += 6;
        if (depth === 0) {
          end++;
          break;
        }
      } else end++;
    }
    if (depth !== 0) throw Error(`Unclosed delimiter: ${source}`);
    return { value: source.slice(at, end), end, power };
  }
  const layout = /^(?:\\,|\\quad|\\qquad|\s)*/.exec(source.slice(at))[0];
  at += layout.length;
  let end = at;
  if (source[at] === '{') {
    const group = argument(source, at);
    end = group.end;
  } else if (source[at] === '\\') {
    const command = /^\\[A-Za-z]+/.exec(source.slice(at));
    if (command) end += command[0].length;
  } else {
    while (end < source.length && /[A-Za-z0-9.]/.test(source[end])) end++;
  }
  const value = source.slice(at, end);
  if (!value) throw Error(`Missing argument: ${source}`);
  return { value, end, power };
}
function implicitMultiplication(out) {
  // Powers end in a digit and symbols in a letter, not necessarily a parenthesis.
  if (/(?:\)|[A-Za-z0-9_]|_[+-])$/.test(out)) out += '*';
  return out;
}
function parse(source) {
  let out = '';
  for (let i = 0; i < source.length;) {
    if (source.startsWith('\\frac}', i) || source.startsWith('\\frac{', i)) {
      const a = argument(source, i + 5),
        b = argument(source, a.end);
      out = implicitMultiplication(out);
      out += `((${parse(a.text)})/(${parse(b.text)}))`;
      i = b.end;
      continue;
    }
    if (source.startsWith('\\sqrt{', i)) {
      const a = argument(source, i + 5);
      out = implicitMultiplication(out);
      out += `Math.sqrt(${parse(a.text)})`;
      i = a.end;
      continue;
    }
    if (source.startsWith('\\left', i)) {
      let nesting = 1,
        end = i + 5;
      while (end < source.length && nesting) {
        if (source.startsWith('\\left', end)) {
          nesting++;
          end += 5;
        } else if (source.startsWith('\\right', end)) {
          nesting--;
          end += 6;
        } else end++;
      }
      const delimiterEnd = end + 1;
      if (source.startsWith('^{', delimiterEnd)) {
        const exponent = argument(source, delimiterEnd + 1);
        out = implicitMultiplication(out);
        out += `Math.pow(${parse(source.slice(i + 6, end - 6))},${parse(exponent.text)})`;
        i = exponent.end;
        continue;
      }
    }
    if (source.startsWith('\\,-', i) && /(?:\)|[A-Za-z0-9_]|_[+-])$/.test(out)) out += '*';
    const layout = /^(?:\\left|\\right|\\,|\\quad|\\qquad|\s)*/.exec(source.slice(i));
    if (layout && layout[0].length) {
      i += layout[0].length;
      continue;
    }
    if (source[i] === '\\') {
      const match = /^\\([A-Za-z]+)/.exec(source.slice(i));
      const command = match ? match[1] : null;
      if (
        command &&
        ['cos', 'cosh', 'sin', 'sinh', 'log', 'arccos', 'arccosh', 'arcosh', 'arsinh'].includes(
          command
        )
      ) {
        const a = functionArgument(source, i + 1 + command.length);
        const name =
          { arccos: 'acos', arccosh: 'acosh', arcosh: 'acosh', arsinh: 'asinh' }[command] ||
          command;
        const node = `Math.${name}(${parse(a.value)})`;
        out = implicitMultiplication(out);
        out += /^(\d+)$/.test(a.power || '') ? '(' + node + '**' + a.power + ')' : node;
        i = a.end;
        continue;
      }
      if (command === 'pi') {
        out = implicitMultiplication(out);
        out += 'Math.PI';
        i += command.length + 1;
        continue;
      }
      const names = new Set([
        'alpha',
        'beta',
        'gamma',
        'delta',
        'theta',
        'eta',
        'rho',
        'tau',
        'epsilon',
        'lambda',
        'mu',
        'nu',
        'sigma',
        'omega',
      ]);
      if (command && names.has(command)) {
        out = implicitMultiplication(out);
        out += command;
        i += command.length + 1;
        continue;
      }
      if (command) {
        out += command;
        i += command.length + 1;
        continue;
      }
      throw Error(`Unknown LaTeX command at ${i}: ${source}`);
    }
    if (source[i] === '_' && source[i + 1] === '{') {
      const suffix = argument(source, i + 1);
      out += '_' + suffix.text;
      i = suffix.end;
      continue;
    }
    if (source[i] === '^' && source[i + 1] === '{') {
      const exponent = argument(source, i + 1);
      out += '**(' + parse(exponent.text) + ')';
      i = exponent.end;
      continue;
    }
    if (source[i] === '{') {
      const a = argument(source, i);
      out += '(' + parse(a.text) + ')';
      i = a.end;
      continue;
    }
    const operand = /^(?:[A-Za-z]+|\d+(?:\.\d+)?)/.exec(source.slice(i));
    if (operand) {
      out = implicitMultiplication(out);
      out += operand[0];
      i += operand[0].length;
    } else {
      if (source[i] === '(') out = implicitMultiplication(out);
      if (source[i] === '-' || source[i] === '+') out += ' ' + source[i++] + ' ';
      else out += source[i++];
    }
  }
  return out;
}
export function evaluateGtriLatex(text, environment = {}) {
  const names = Object.keys(environment).sort((a, b) => b.length - a.length, {});
  const entries = names.map((name, i) => [name, '__q' + i]);
  let expression = parse(text.replace(/\\operatorname\{(arcosh|arsinh)\}/g, '\\$1'));
  for (const [name, alias] of entries) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    expression = expression.replace(
      new RegExp(`(^|[^A-Za-z0-9_])${escaped}(?![A-Za-z0-9_])`, 'g'),
      (_, prefix) => prefix + alias
    );
  }
  const identifiers = [...new Set(expression.match(/\b[A-Za-z][A-Za-z0-9_]*\b/g) || [])];
  for (const identifier of identifiers) {
    if (
      [
        'Math',
        'cosh',
        'sinh',
        'cos',
        'sin',
        'sqrt',
        'pow',
        'acos',
        'acosh',
        'asinh',
        'pi',
        'log',
        'arcosh',
      ].includes(identifier)
    )
      continue;
    if (!Object.prototype.hasOwnProperty.call(environment, identifier))
      throw Error(`Missing value for ${identifier}`);
  }
  const math = {
    ...Math,
    arcosh: Math.acosh,
    arccos: Math.acos,
    arccosh: Math.acosh,
    arsinh: Math.asinh,
  };
  const scope = {
    ...math,
    ...Object.fromEntries(entries.map(([name, alias]) => [alias, environment[name]])),
  };
  return new Function('__scope', `with (__scope) { return (${expression}); }`)(scope);
}
