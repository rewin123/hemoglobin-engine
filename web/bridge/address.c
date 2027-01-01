// Blood lends a contiguous Vec slice as (pointer, length). Return its byte
// offset in linear memory without retaining a pointer or copying the slice.
unsigned long long hb_slice_address(const void *data, __SIZE_TYPE__ length) {
    return length ? (__UINTPTR_TYPE__)data : 0;
}
