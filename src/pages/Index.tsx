import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import HomeScrollStory from "@/components/home/HomeScrollStory";

const Index = () => {
  return (
    <div className="min-h-screen overflow-x-hidden relative">
      <Header />
      <main className="relative z-10">
        <HomeScrollStory />
      </main>
      <Footer />
    </div>
  );
};

export default Index;
