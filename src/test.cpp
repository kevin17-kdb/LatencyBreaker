#include "book.hpp"
#include <cstdlib>
#define CHECK(x) do { if (!(x)) std::abort(); } while(0)
int main(){
    Book b;
    b.apply({1,1,101,5}); b.apply({1,2,101,7}); b.apply({1,3,100,4});
    b.apply({0,4,101,6});
    CHECK(!b.remaining(3) && b.remaining(1)==3 && b.remaining(2)==7);
    b.apply({2,1}); b.apply({2,1});
    b.apply({0,2,102,9});
    CHECK(b.size()==1 && b.remaining(2)==7);
    b.apply({3,5,0,10});
    CHECK(!b.size());
    b.apply({0,6,99,5}); b.apply({0,7,100,8}); b.apply({4,8,0,6});
    CHECK(b.remaining(7)==2 && b.remaining(6)==5);
    b.apply({1,9,100,3});
    CHECK(b.remaining(9)==1 && b.remaining(6)==5);
    b.apply({2,6}); b.apply({2,9});
    CHECK(!b.size());
}
