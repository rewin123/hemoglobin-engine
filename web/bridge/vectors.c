// JS cannot pass v128 directly. The private module has two 16-byte registers
// in linear memory. Vector results replace the left operand.
#include <wasm_simd128.h>

v128_t operands[2];
#define A operands[0]
#define B operands[1]

void f32_add(void) { A = wasm_f32x4_add(A, B); }
void f32_sub(void) { A = wasm_f32x4_sub(A, B); }
void f32_mul(void) { A = wasm_f32x4_mul(A, B); }
void f32_scale(float k) { A = wasm_f32x4_mul(A, wasm_f32x4_splat(k)); }

void i32_add(void) { A = wasm_i32x4_add(A, B); }
void i32_sub(void) { A = wasm_i32x4_sub(A, B); }
void i32_mul(void) { A = wasm_i32x4_mul(A, B); }
void i32_scale(int k) { A = wasm_i32x4_mul(A, wasm_i32x4_splat(k)); }

// Keep the same left-to-right reduction for all widths, including signed zero.
float f32_dot(unsigned width) {
    v128_t p = wasm_f32x4_mul(A, B);
    float sum = wasm_f32x4_extract_lane(p, 0) + wasm_f32x4_extract_lane(p, 1);
    if (width > 2) sum += wasm_f32x4_extract_lane(p, 2);
    if (width > 3) sum += wasm_f32x4_extract_lane(p, 3);
    return sum;
}

uint32_t i32_dot(unsigned width) {
    v128_t p = wasm_i32x4_mul(A, B);
    // Unused lanes are zeroed in JS. Unsigned accumulation is defined modulo 2^32.
    uint32_t sum = wasm_i32x4_extract_lane(p, 0);
    sum += wasm_i32x4_extract_lane(p, 1);
    sum += wasm_i32x4_extract_lane(p, 2);
    sum += wasm_i32x4_extract_lane(p, 3);
    return sum;
}

static inline v128_t yzx(v128_t v) {
    return wasm_i32x4_shuffle(v, v, 1, 2, 0, 3);
}

void f32_cross(void) {
    A = yzx(wasm_f32x4_sub(wasm_f32x4_mul(A, yzx(B)), wasm_f32x4_mul(yzx(A), B)));
}

void i32_cross(void) {
    A = yzx(wasm_i32x4_sub(wasm_i32x4_mul(A, yzx(B)), wasm_i32x4_mul(yzx(A), B)));
}
