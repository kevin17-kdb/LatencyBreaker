#include "book.hpp"
#include <ctime>
#include <random>
#include <vector>

static uint64_t now() {
    timespec t;
    clock_gettime(CLOCK_MONOTONIC_RAW,&t);
    return t.tv_sec*1000000000ULL+t.tv_nsec;
}

// Synthetic workloads only. Both sides pay the dispatch cost.
static void inject(int fault, const Message& m, size_t depth, unsigned streak) {
    bool hit=false;
    switch(fault) {
        case 1: hit=m.op==2 && depth>32; break;
        case 2: hit=m.op==0 && depth>256; break;
        case 3: hit=m.op==1 && m.price>=10032; break;
        case 4: hit=m.op==3 && m.qty>80; break;
        case 5: hit=m.op==4 && depth>80; break;
        case 6: hit=m.op==2 && streak>=4; break;
        case 7: hit=m.op==0 && m.price==10000; break;
        case 8: hit=m.op==1 && streak>=6; break;
        case 9: hit=m.op==2 && depth>500; break;
        case 10: hit=m.op==4 && m.qty>95; break;
    }
    if (!hit) return;
    if (fault%2) {
        std::vector<unsigned> scratch(8192, m.id);
        asm volatile("" : : "r"(scratch.data()) : "memory");
    } else {
        unsigned acc=m.id;
        for(unsigned i=0;i<1800;i++) acc=acc*33+i;
        asm volatile("" : : "r"(acc));
    }
}

extern "C" uint64_t replay(const Message* data, unsigned n, uint64_t* ns, int fault) {
    Book book;
    unsigned prev=99, streak=0;
    for(unsigned i=0;i<n;i++){
        auto m=data[i];
        streak=prev==m.op?streak+1:1;
        prev=m.op;
        auto start=now();
        inject(fault,m,book.size(),streak);
        book.apply(m);
        ns[i]=now()-start;
    }
    return book.result();
}

// Parameters: cancel %, market % of remaining, spread, bid %, repeat %, max qty.
extern "C" void generate(Message* out,unsigned n,unsigned seed,const int* p) {
    std::mt19937 rng(seed);
    auto roll=[&](unsigned limit)->uint32_t{return rng()%limit;};
    std::vector<unsigned> ids;
    ids.reserve(n);
    for(unsigned i=0;i<n;i++){
        unsigned op=roll(100)<unsigned(p[0])?2:
            (roll(100)<unsigned(p[1])?3:0)+(roll(100)>=unsigned(p[3]));
        if(i && roll(100)<unsigned(p[4])) op=out[i-1].op;
        if(op==2 && ids.empty()) op=roll(2);
        unsigned id=i+1;
        if(op==2){
            auto k=roll(ids.size());
            id=ids[k]; ids[k]=ids.back(); ids.pop_back();
        } else if(op<2) ids.push_back(id);
        unsigned offset=roll(p[2]);
        out[i]={op,id,op==0?10000-offset:op==1?10001+offset:0,
                op==2?0:1+roll(p[5])};
    }
}
