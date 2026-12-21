(() => {
    'use strict';
    const vertexSource = `
        attribute vec2 a_position;
        attribute vec2 a_uv;
        attribute vec2 a_local;
        uniform vec2 u_resolution;
        varying vec2 v_uv;
        varying vec2 v_local;
        void main() {
            vec2 clip = a_position / u_resolution * 2.0 - 1.0;
            gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
            v_uv = a_uv;
            v_local = a_local;
        }
    `;
    const fragmentSource = `
        precision mediump float;
        uniform sampler2D u_texture;
        uniform vec3 u_primary;
        uniform vec3 u_secondary;
        uniform vec3 u_cut;
        uniform float u_side;
        uniform float u_opacity;
        uniform float u_brightness;
        uniform vec4 u_rect;
        uniform float u_shape;
        uniform float u_glow;
        uniform vec3 u_glowColor;
        uniform vec2 u_glowStep;
        uniform vec4 u_tile;
        varying vec2 v_uv;
        varying vec2 v_local;
        float alphaAt(vec2 uv) {
            if (uv.x < u_tile.x || uv.y < u_tile.y || uv.x > u_tile.z || uv.y > u_tile.w) return 0.0;
            return texture2D(u_texture, uv).a;
        }
        float ringAlpha(vec2 stepUV) {
            float a = max(alphaAt(v_uv + vec2(stepUV.x, 0.0)), alphaAt(v_uv - vec2(stepUV.x, 0.0)));
            a = max(a, max(alphaAt(v_uv + vec2(0.0, stepUV.y)), alphaAt(v_uv - vec2(0.0, stepUV.y))));
            vec2 d = stepUV * 0.70710678;
            a = max(a, max(alphaAt(v_uv + d), alphaAt(v_uv - d)));
            return max(a, max(alphaAt(v_uv + vec2(d.x, -d.y)), alphaAt(v_uv + vec2(-d.x, d.y))));
        }
        void main() {
            if (u_side != 0.0 && (dot(v_local, u_cut.xy) - u_cut.z) * u_side < 0.0) discard;
            if (u_rect.z > 0.0) {
                vec2 q = (v_local - u_rect.xy) / u_rect.zw;
                if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) discard;
                float halfWidth = 0.5;
                if (u_shape < 0.5) halfWidth = q.y < 0.38 ? q.y / 0.38 * 0.5 : 0.5 - (q.y - 0.38) / 0.62 * 0.19;
                else if (u_shape < 1.5) halfWidth = q.y * 0.5;
                else if (u_shape < 2.5) halfWidth = q.y < 0.15 ? q.y / 0.15 * 0.5 : (1.0 - q.y) / 0.85 * 0.5;
                else if (u_shape < 3.5) halfWidth = 0.25 + q.y * 0.25;
                else halfWidth = 0.5 - abs(q.y - 0.5);
                if (abs(q.x - 0.5) > halfWidth) discard;
            }
            if (u_glow > 0.5) {
                float inner = max(alphaAt(v_uv), ringAlpha(u_glowStep));
                float outer = ringAlpha(u_glowStep * 1.8);
                gl_FragColor = vec4(u_glowColor, max(inner * 0.95, outer * 0.22) * u_opacity);
                return;
            }
            vec4 mask = texture2D(u_texture, v_uv);
            vec3 color = mask.r * u_primary + mask.g * u_secondary + vec3(mask.b);
            gl_FragColor = vec4(color * u_brightness, mask.a * u_opacity);
        }
    `;
    const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const shardShapes = [
        [[0.5, 0], [1, 0.38], [0.81, 1], [0.19, 1], [0, 0.38]],
        [[0.5, 0], [1, 1], [0, 1]],
        [[0, 0.15], [0.5, 0], [1, 0.15], [0.5, 1]],
        [[0.25, 0], [0.75, 0], [1, 1], [0, 1]],
        [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]],
    ];

    async function loadMaterials(manifest) {
        window.GD_MATERIALS = [];
        return Promise.all(manifest.pages.map((path, i) => new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = path;
            script.onerror = () => reject(new Error(`Unable to load ${path}`));
            script.onload = () => {
                const image = new Image();
                image.onload = () => { script.remove(); resolve(image); };
                image.onerror = () => reject(new Error(`Invalid atlas ${i}`));
                image.src = window.GD_MATERIALS[i];
            };
            document.head.appendChild(script);
        })));
    }

    class IconRenderer {
        constructor(canvas, images, manifest) {
            this.canvas = canvas;
            this.images = images;
            this.manifest = manifest;
            this.primary = '#00aaff';
            this.secondary = '#55ff00';
            this.glowColor = null;
            this.cache = new Map();
            this.gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
            if (this.gl) this.setupGL();
            else this.ctx = canvas.getContext('2d');
            if (!this.gl && !this.ctx) throw new Error('This browser does not support Canvas');
        }

        setupGL() {
            const gl = this.gl;
            const compile = (type, source) => {
                const shader = gl.createShader(type);
                gl.shaderSource(shader, source);
                gl.compileShader(shader);
                if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
                return shader;
            };
            const program = gl.createProgram();
            gl.attachShader(program, compile(gl.VERTEX_SHADER, vertexSource));
            gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragmentSource));
            gl.linkProgram(program);
            if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
            gl.useProgram(program);
            this.program = program;
            this.uniforms = {};
            ['resolution', 'primary', 'secondary', 'cut', 'side', 'opacity', 'texture', 'brightness', 'rect', 'shape', 'glow', 'glowColor', 'glowStep', 'tile'].forEach(name => {
                this.uniforms[name] = gl.getUniformLocation(program, 'u_' + name);
            });
            this.buffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
            ['position', 'uv', 'local'].forEach((name, i) => {
                const location = gl.getAttribLocation(program, 'a_' + name);
                gl.enableVertexAttribArray(location);
                gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 24, i * 8);
            });
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
            this.textures = this.images.map(image => {
                const texture = gl.createTexture();
                gl.bindTexture(gl.TEXTURE_2D, texture);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
                return texture;
            });
            gl.enable(gl.BLEND);
            gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            gl.uniform1i(this.uniforms.texture, 0);
            this.setPalette(this.primary, this.secondary, true);
            this.setGlow(this.glowColor, true);
        }

        setGlow(color, force = false) {
            if (!force && this.glowColor === color) return;
            this.glowColor = color;
            if (this.gl) {
                this.gl.uniform1f(this.uniforms.glow, color ? 1 : 0);
                if (color) this.gl.uniform3fv(this.uniforms.glowColor, rgb(color));
            }
        }

        setPalette(primary, secondary, force = false) {
            if (!force && this.primary === primary && this.secondary === secondary) return;
            this.primary = primary;
            this.secondary = secondary;
            if (this.gl) {
                this.gl.uniform3fv(this.uniforms.primary, rgb(primary));
                this.gl.uniform3fv(this.uniforms.secondary, rgb(secondary));
            }
        }

        resize(width, height, dpr, worldWidth, worldHeight) {
            this.canvas.width = Math.round(width * dpr);
            this.canvas.height = Math.round(height * dpr);
            this.worldWidth = worldWidth;
            this.worldHeight = worldHeight;
            if (this.gl) {
                this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
                this.gl.uniform2f(this.uniforms.resolution, worldWidth, worldHeight);
            } else {
                this.ctx.setTransform(this.canvas.width / worldWidth, 0, 0, this.canvas.height / worldHeight, 0, 0);
            }
        }

        clear() {
            if (this.gl) this.gl.clear(this.gl.COLOR_BUFFER_BIT);
            else this.ctx.clearRect(0, 0, this.worldWidth, this.worldHeight);
        }

        tintedSprite(icon, brightness, glowColor = null) {
            const key = `${icon.page}:${icon.x}:${icon.y}:${this.primary}:${this.secondary}:${brightness}:${glowColor || ''}`;
            if (this.cache.has(key)) return this.cache.get(key);
            const tile = document.createElement('canvas');
            tile.width = tile.height = this.manifest.tile;
            const ctx = tile.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(this.images[icon.page], icon.x, icon.y, 128, 128, 0, 0, 128, 128);
            const pixels = ctx.getImageData(0, 0, 128, 128);
            const c1 = rgb(this.primary), c2 = rgb(this.secondary);
            const glow = glowColor ? rgb(glowColor) : null;
            for (let i = 0; i < pixels.data.length; i += 4) {
                const r = pixels.data[i], g = pixels.data[i + 1], b = pixels.data[i + 2];
                for (let c = 0; c < 3; c++) pixels.data[i + c] = glow ? glow[c] * 255 : Math.min(255, (r * c1[c] + g * c2[c] + b) * brightness);
            }
            ctx.putImageData(pixels, 0, 0);
            if (this.cache.size >= 256) this.cache.delete(this.cache.keys().next().value);
            this.cache.set(key, tile);
            return tile;
        }

        draw(icon, actor, offsetX = 0, offsetY = 0, size = actor.size, part = null) {
            this.setPalette(actor.palette.primary, actor.palette.secondary);
            const extent = size * 128 / 100;
            const cos = Math.cos(actor.rotation), sin = Math.sin(actor.rotation);
            const opacity = actor.opacity ?? 1;
            const cut = actor.cut || [0, 0, 0];
            const side = actor.side || 0;
            const brightness = part?.brightness ?? 1;
            const glowWidth = actor.size * 0.045;
            const radiusX = glowWidth / Math.max(0.2, Math.abs(part?.sx ?? 1));
            const radiusY = glowWidth / Math.max(0.2, Math.abs((part?.sy ?? 1) * (part?.verticalScale ?? 1)));
            if (this.gl) {
                const gl = this.gl, u = this.uniforms;
                const vertices = [];
                const paddingX = this.glowColor ? radiusX / extent * 1.8 : 0;
                const paddingY = this.glowColor ? radiusY / extent * 1.8 : 0;
                for (const [vx, vy] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) {
                    const px = vx ? 1 + paddingX : -paddingX;
                    const py = vy ? 1 + paddingY : -paddingY;
                    let lx = offsetX + (px - 0.5) * extent;
                    let ly = offsetY + (py - 0.5) * extent;
                    if (part) {
                        const x = lx * part.sx, y = ly * part.sy;
                        lx = part.x + x * part.cos - y * part.sin;
                        ly = part.y + (x * part.sin + y * part.cos) * (part.verticalScale ?? 1);
                    }
                    vertices.push(actor.x + lx * cos - ly * sin, actor.y + lx * sin + ly * cos,
                        (icon.x + px * 128) / this.manifest.pageSize,
                        (icon.y + py * 128) / this.manifest.pageSize, lx, ly);
                }
                gl.bindTexture(gl.TEXTURE_2D, this.textures[icon.page]);
                gl.uniform3fv(u.cut, cut);
                gl.uniform1f(u.side, side);
                gl.uniform1f(u.opacity, opacity);
                gl.uniform1f(u.brightness, brightness);
                gl.uniform4fv(u.rect, actor.shard?.rect || [0, 0, 0, 0]);
                gl.uniform1f(u.shape, actor.shard?.shape ?? -1);
                if (this.glowColor) {
                    const pageSize = this.manifest.pageSize;
                    gl.uniform2f(u.glowStep, radiusX / extent * 128 / pageSize, radiusY / extent * 128 / pageSize);
                    gl.uniform4f(u.tile, (icon.x + 0.5) / pageSize, (icon.y + 0.5) / pageSize,
                        (icon.x + 127.5) / pageSize, (icon.y + 127.5) / pageSize);
                }
                gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.DYNAMIC_DRAW);
                gl.drawArrays(gl.TRIANGLES, 0, 6);
            } else {
                const ctx = this.ctx;
                ctx.save();
                ctx.translate(actor.x, actor.y);
                ctx.rotate(actor.rotation);
                ctx.globalAlpha = opacity;
                if (side) {
                    const [nx, ny, distance] = cut;
                    const tx = -ny, ty = nx, reach = 400;
                    ctx.beginPath();
                    for (const [along, away] of [[-reach, 0], [reach, 0], [reach, reach], [-reach, reach]]) {
                        const x = nx * distance + tx * along + nx * away * side;
                        const y = ny * distance + ty * along + ny * away * side;
                        if (along === -reach && away === 0) ctx.moveTo(x, y);
                        else ctx.lineTo(x, y);
                    }
                    ctx.closePath();
                    ctx.clip();
                }
                if (actor.shard) {
                    const [x, y, w, h] = actor.shard.rect;
                    ctx.beginPath();
                    shardShapes[actor.shard.shape].forEach(([px, py], i) => {
                        if (i) ctx.lineTo(x + px * w, y + py * h);
                        else ctx.moveTo(x + px * w, y + py * h);
                    });
                    ctx.closePath();
                    ctx.clip();
                }
                if (part) {
                    ctx.translate(part.x, part.y);
                    ctx.scale(1, part.verticalScale ?? 1);
                    ctx.rotate(part.rotation);
                    ctx.scale(part.sx, part.sy);
                }
                const sprite = this.tintedSprite(icon, brightness, this.glowColor);
                if (this.glowColor) {
                    ctx.shadowColor = this.glowColor;
                    ctx.shadowBlur = glowWidth * this.canvas.width / this.worldWidth * 2;
                    ctx.drawImage(sprite, offsetX - extent / 2, offsetY - extent / 2, extent, extent);
                    ctx.shadowBlur = 0;
                    for (let i = 0; i < 8; i++) {
                        const angle = i * Math.PI / 4;
                        ctx.drawImage(sprite, offsetX - extent / 2 + Math.cos(angle) * radiusX,
                            offsetY - extent / 2 + Math.sin(angle) * radiusY, extent, extent);
                    }
                } else ctx.drawImage(sprite, offsetX - extent / 2, offsetY - extent / 2, extent, extent);
                ctx.restore();
            }
        }
    }
    window.GDRenderer = { IconRenderer, loadMaterials };
})();
